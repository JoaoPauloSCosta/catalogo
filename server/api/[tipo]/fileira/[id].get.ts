import type { Provedor } from '#shared/types/catalogo'
import { FILEIRAS } from '#shared/utils/fileiras'

export default defineEventHandler(async (event) => {
  const tipo = validarTipo(getRouterParam(event, 'tipo'))
  const id = getRouterParam(event, 'id')
  const def = tipo ? FILEIRAS[tipo].find(f => f.id === id) : undefined
  if (!tipo || !def)
    throw createError({ statusCode: 400, message: 'Fileira inválida.' })

  const query: Record<string, string> = {
    watch_region: 'BR',
    with_watch_monetization_types: 'flatrate',
    sort_by: 'popularity.desc',
  }
  if (id !== 'populares') query.with_genres = id!

  if (tipo === 'tv') {
    const { results = [] } = await tmdb<{ results: any[] }>(`/discover/${tipo}`, query)

    // O discover não traz os streamings de cada título: busca um a um (em cache). Quem falhar fica fora da fileira.
    const respostas = await Promise.allSettled(results.map(r => tmdb(`/${tipo}/${r.id}/watch/providers`)))
    const provedoresPorId = new Map<number, Provedor[]>()
    respostas.forEach((r, i) => {
      if (r.status === 'fulfilled') provedoresPorId.set(results[i].id, extrairProvedores(r.value))
    })

    return montarFileira(results, tipo, provedoresPorId)
  }

  // Filmes: consulta TMDB e IMDb (Cinemeta) em paralelo; falha no IMDb nunca derruba a fileira do TMDB.
  const caminhoImdb = def.generoImdb
    ? `/catalog/movie/top/genre=${encodeURIComponent(def.generoImdb)}.json`
    : '/catalog/movie/top.json'

  const [{ results = [] }, catalogoImdb] = await Promise.all([
    tmdb<{ results: any[] }>('/discover/movie', query),
    imdb<{ metas?: any[] }>(caminhoImdb).catch(() => ({ metas: [] })),
  ])

  // Para filmes, /movie/{id}?append_to_response=watch/providers traz provedores + imdb_id na mesma chamada (em cache).
  const respostas = await Promise.allSettled(
    results.map(r => tmdb(`/movie/${r.id}`, { append_to_response: 'watch/providers' })),
  )
  const provedoresPorId = new Map<number, Provedor[]>()
  const extrasPorId = new Map<number, { imdbId?: string | null, originalTitle?: string | null }>()
  respostas.forEach((r, i) => {
    if (r.status !== 'fulfilled') return
    const item = results[i]
    provedoresPorId.set(item.id, extrairProvedores(r.value['watch/providers']))
    extrasPorId.set(item.id, {
      imdbId: r.value.imdb_id ?? null,
      originalTitle: r.value.original_title ?? item.original_title ?? null,
    })
  })

  const titulosTmdb = montarFileira(results, 'movie', provedoresPorId)
  const existentes = titulosTmdb.map((t) => {
    const extra = extrasPorId.get(Number(t.id))
    return {
      tmdbId: Number(t.id),
      imdbId: extra?.imdbId ?? null,
      nomes: [t.nome, extra?.originalTitle],
    }
  })

  const titulosImdb = filtrarExclusivosImdb(catalogoImdb.metas ?? [], existentes, 20)
  return [...titulosTmdb, ...titulosImdb]
})
