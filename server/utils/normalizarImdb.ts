// Funções puras: resposta crua do IMDb (Cinemeta) -> tipos do app + deduplicação contra o TMDB.
import type { Detalhes, Titulo } from '../../shared/types/catalogo'

const GENEROS_PT: Record<string, string> = {
  Action: 'Ação',
  Adventure: 'Aventura',
  Animation: 'Animação',
  Biography: 'Biografia',
  Comedy: 'Comédia',
  Crime: 'Crime',
  Documentary: 'Documentário',
  Drama: 'Drama',
  Family: 'Família',
  Fantasy: 'Fantasia',
  'Film-Noir': 'Film Noir',
  History: 'História',
  Horror: 'Terror',
  Music: 'Música',
  Musical: 'Musical',
  Mystery: 'Mistério',
  Romance: 'Romance',
  'Sci-Fi': 'Ficção científica',
  Sport: 'Esporte',
  Thriller: 'Suspense',
  War: 'Guerra',
  Western: 'Faroeste',
}

export interface ReferenciaExistente {
  tmdbId?: number | null
  imdbId?: string | null
  nomes?: (string | null | undefined)[]
}

export function validarIdImdb(v: unknown): string | null {
  return typeof v === 'string' && /^tt\d{5,12}$/.test(v) ? v : null
}

export function normalizarNome(nome: string | null | undefined): string {
  if (!nome) return ''
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function traduzirGeneroImdb(genero: string): string {
  return GENEROS_PT[genero] ?? genero
}

export function extrairDuracaoImdb(runtime: unknown): number | null {
  if (typeof runtime === 'number') return runtime > 0 ? Math.round(runtime) : null
  if (typeof runtime !== 'string') return null
  const texto = runtime.trim()
  const iso = texto.match(/^PT(?:(\d+)H)?(?:(\d+)M)?$/i)
  if (iso && (iso[1] || iso[2])) {
    const total = (Number(iso[1] ?? 0) * 60) + Number(iso[2] ?? 0)
    return total > 0 ? total : null
  }
  const horasMin = texto.match(/(\d+)\s*h(?:\s*(\d+)\s*m(?:in)?)?/i)
  if (horasMin) {
    const total = (Number(horasMin[1]) * 60) + Number(horasMin[2] ?? 0)
    return total > 0 ? total : null
  }
  const minutos = texto.match(/(\d+)\s*min/i) ?? texto.match(/^(\d+)$/)
  if (minutos) {
    const total = Number(minutos[1])
    return total > 0 ? total : null
  }
  return null
}

export function extrairAnoImdb(raw: any): string | null {
  for (const campo of [raw?.year, raw?.releaseInfo, raw?.released]) {
    if (typeof campo === 'number' && campo >= 1888) return String(campo)
    if (typeof campo === 'string') {
      const m = campo.match(/\b(1[89]\d{2}|20\d{2})\b/)
      if (m) return m[1]!
    }
  }
  return null
}

export function extrairTrailerImdb(raw: any): string | null {
  const trailers: any[] = Array.isArray(raw?.trailers) ? raw.trailers : []
  const escolhido = trailers.find(t => t?.type === 'Trailer' && typeof t?.source === 'string' && t.source)
    ?? trailers.find(t => typeof t?.source === 'string' && t.source)
  if (escolhido) return escolhido.source

  const streams: any[] = Array.isArray(raw?.trailerStreams) ? raw.trailerStreams : []
  const yt = streams.find(t => typeof t?.ytId === 'string' && t.ytId)
  return yt?.ytId ?? null
}

export function paraTituloImdb(raw: any): Titulo | null {
  const id = validarIdImdb(raw?.imdb_id ?? raw?.id)
  const nome = typeof raw?.name === 'string' ? raw.name.trim() : ''
  if (!id || !nome) return null

  return {
    id,
    tipo: 'movie',
    origem: 'imdb',
    nome,
    sinopse: typeof raw?.description === 'string' ? raw.description : '',
    poster: typeof raw?.poster === 'string' && raw.poster ? raw.poster : null,
    fundo: typeof raw?.background === 'string' && raw.background ? raw.background : null,
    provedores: [],
  }
}

export function paraDetalhesImdb(raw: any): Detalhes {
  const base = paraTituloImdb(raw) ?? {
    id: validarIdImdb(raw?.imdb_id ?? raw?.id) ?? '',
    tipo: 'movie' as const,
    origem: 'imdb' as const,
    nome: typeof raw?.name === 'string' ? raw.name.trim() : '',
    sinopse: typeof raw?.description === 'string' ? raw.description : '',
    poster: typeof raw?.poster === 'string' && raw.poster ? raw.poster : null,
    fundo: typeof raw?.background === 'string' && raw.background ? raw.background : null,
    provedores: [],
  }

  const generosBrutos: unknown[] = Array.isArray(raw?.genres)
    ? raw.genres
    : Array.isArray(raw?.genre)
      ? raw.genre
      : []

  const notaNum = Number(raw?.imdbRating)
  const nota = Number.isFinite(notaNum) && notaNum > 0 && notaNum <= 10
    ? Math.round(notaNum * 10) / 10
    : null

  const elencoBruto: unknown[] = Array.isArray(raw?.cast) ? raw.cast : []

  return {
    ...base,
    ano: extrairAnoImdb(raw),
    duracaoMin: extrairDuracaoImdb(raw?.runtime),
    temporadas: null,
    generos: generosBrutos
      .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
      .map(traduzirGeneroImdb),
    nota,
    elenco: elencoBruto
      .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
      .slice(0, 10)
      .map(nome => ({ nome, personagem: '', foto: null })),
    trailer: extrairTrailerImdb(raw),
    linkJustWatch: null,
    linkImdb: base.id ? `https://www.imdb.com/title/${base.id}/` : null,
  }
}

// Filtra filmes do IMDb ignorando qualquer título já presente na lista atual do TMDB
// (por IMDb ID, TMDB ID ou nome normalizado — cobrindo título em português e título original).
export function filtrarExclusivosImdb(
  metas: any[],
  existentes: ReferenciaExistente[],
  limite = 20,
): Titulo[] {
  const tmdbIds = new Set<number>()
  const imdbIds = new Set<string>()
  const nomesExistentes = new Set<string>()

  for (const ref of existentes) {
    if (typeof ref.tmdbId === 'number' && ref.tmdbId > 0) tmdbIds.add(ref.tmdbId)
    const imdbId = validarIdImdb(ref.imdbId)
    if (imdbId) imdbIds.add(imdbId)
    for (const n of ref.nomes ?? []) {
      const norm = normalizarNome(n)
      if (norm) nomesExistentes.add(norm)
    }
  }

  const vistosImdb = new Set<string>()
  const vistosNomes = new Set<string>()
  const resultado: Titulo[] = []

  for (const raw of metas ?? []) {
    if (resultado.length >= limite) break
    if (raw?.type && raw.type !== 'movie') continue

    const imdbId = validarIdImdb(raw?.imdb_id ?? raw?.id)
    if (!imdbId || imdbIds.has(imdbId) || vistosImdb.has(imdbId)) continue

    const tmdbId = typeof raw?.moviedb_id === 'number' ? raw.moviedb_id : null
    if (tmdbId !== null && tmdbIds.has(tmdbId)) continue

    const nomeNorm = normalizarNome(raw?.name)
    if (!nomeNorm || nomesExistentes.has(nomeNorm) || vistosNomes.has(nomeNorm)) continue

    const titulo = paraTituloImdb(raw)
    if (!titulo) continue

    vistosImdb.add(imdbId)
    vistosNomes.add(nomeNorm)
    resultado.push(titulo)
  }

  return resultado
}
