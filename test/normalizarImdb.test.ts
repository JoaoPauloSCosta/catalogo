import { describe, expect, it } from 'vitest'
import {
  extrairAnoImdb,
  extrairDuracaoImdb,
  extrairTrailerImdb,
  filtrarExclusivosImdb,
  normalizarNome,
  paraDetalhesImdb,
  paraTituloImdb,
  traduzirGeneroImdb,
  validarIdImdb,
} from '../server/utils/normalizarImdb'

describe('validarIdImdb', () => {
  it('aceita ids válidos do IMDb', () => {
    expect(validarIdImdb('tt0848228')).toBe('tt0848228')
    expect(validarIdImdb('tt45368240')).toBe('tt45368240')
  })
  it('rejeita ids inválidos', () => {
    for (const v of ['550', 'TT0848228', 'tt123', 'tt0848228/extra', '', undefined, null])
      expect(validarIdImdb(v)).toBeNull()
  })
})

describe('normalizarNome', () => {
  it('remove acentos, pontuação e padroniza espaços e caixa', () => {
    expect(normalizarNome('  Os Vingadores: Ultimato! ')).toBe('os vingadores ultimato')
    expect(normalizarNome('Ficção & Ação')).toBe('ficcao acao')
    expect(normalizarNome(undefined)).toBe('')
  })
})

describe('traduzirGeneroImdb', () => {
  it('traduz gêneros conhecidos para português e mantém desconhecidos', () => {
    expect(traduzirGeneroImdb('Action')).toBe('Ação')
    expect(traduzirGeneroImdb('Sci-Fi')).toBe('Ficção científica')
    expect(traduzirGeneroImdb('Indie')).toBe('Indie')
  })
})

describe('extrairDuracaoImdb', () => {
  it('converte formatos comuns para minutos', () => {
    expect(extrairDuracaoImdb('143 min')).toBe(143)
    expect(extrairDuracaoImdb('2h 23min')).toBe(143)
    expect(extrairDuracaoImdb('PT1H50M')).toBe(110)
    expect(extrairDuracaoImdb(95)).toBe(95)
  })
  it('valores inválidos viram null', () => {
    for (const v of ['', '0 min', 0, -10, null, undefined])
      expect(extrairDuracaoImdb(v)).toBeNull()
  })
})

describe('extrairAnoImdb', () => {
  it('extrai ano de year, releaseInfo ou released', () => {
    expect(extrairAnoImdb({ year: '2012' })).toBe('2012')
    expect(extrairAnoImdb({ releaseInfo: '2019–2020' })).toBe('2019')
    expect(extrairAnoImdb({ released: '2026-10-16T00:00:00.000Z' })).toBe('2026')
    expect(extrairAnoImdb({})).toBeNull()
  })
})

describe('extrairTrailerImdb', () => {
  it('prefere item com type Trailer em trailers e cai para trailerStreams', () => {
    expect(extrairTrailerImdb({
      trailers: [{ source: 'clip1', type: 'Clip' }, { source: 'tr1', type: 'Trailer' }],
    })).toBe('tr1')
    expect(extrairTrailerImdb({
      trailerStreams: [{ title: 'T', ytId: 'yt99' }],
    })).toBe('yt99')
    expect(extrairTrailerImdb({})).toBeNull()
  })
})

describe('paraTituloImdb', () => {
  it('converte item válido do Cinemeta em Titulo com origem imdb', () => {
    expect(paraTituloImdb({
      id: 'tt21357150',
      name: 'Avengers: Doomsday',
      description: 'Sinopse',
      poster: 'https://img/p.jpg',
      background: 'https://img/b.jpg',
    })).toEqual({
      id: 'tt21357150',
      tipo: 'movie',
      origem: 'imdb',
      nome: 'Avengers: Doomsday',
      sinopse: 'Sinopse',
      poster: 'https://img/p.jpg',
      fundo: 'https://img/b.jpg',
      provedores: [],
    })
  })
  it('rejeita item sem id válido ou sem nome', () => {
    expect(paraTituloImdb({ id: '123', name: 'X' })).toBeNull()
    expect(paraTituloImdb({ id: 'tt0848228', name: '   ' })).toBeNull()
  })
})

describe('paraDetalhesImdb', () => {
  it('preenche ano, duração, gêneros traduzidos, nota, elenco limitado a 10, trailer e linkImdb', () => {
    const d = paraDetalhesImdb({
      imdb_id: 'tt0848228',
      name: 'The Avengers',
      description: 'Plot',
      poster: 'https://img/p.jpg',
      background: 'https://img/b.jpg',
      year: '2012',
      runtime: '143 min',
      genres: ['Action', 'Sci-Fi'],
      imdbRating: '8.04',
      cast: Array.from({ length: 12 }, (_, i) => `Ator ${i}`),
      trailers: [{ source: 'eOrNdBpGMv8', type: 'Trailer' }],
    })
    expect(d.id).toBe('tt0848228')
    expect(d.origem).toBe('imdb')
    expect(d.ano).toBe('2012')
    expect(d.duracaoMin).toBe(143)
    expect(d.temporadas).toBeNull()
    expect(d.generos).toEqual(['Ação', 'Ficção científica'])
    expect(d.nota).toBe(8)
    expect(d.elenco).toHaveLength(10)
    expect(d.elenco[0]).toEqual({ nome: 'Ator 0', personagem: '', foto: null })
    expect(d.trailer).toBe('eOrNdBpGMv8')
    expect(d.linkJustWatch).toBeNull()
    expect(d.linkImdb).toBe('https://www.imdb.com/title/tt0848228/')
  })
  it('resposta pobre não quebra', () => {
    const d = paraDetalhesImdb({ id: 'tt0000001', name: 'Filme' })
    expect(d.ano).toBeNull()
    expect(d.duracaoMin).toBeNull()
    expect(d.generos).toEqual([])
    expect(d.nota).toBeNull()
    expect(d.elenco).toEqual([])
    expect(d.trailer).toBeNull()
    expect(d.provedores).toEqual([])
  })
})

describe('filtrarExclusivosImdb', () => {
  it('ignora filmes já presentes na lista do TMDB por nome, título original, TMDB ID ou IMDb ID', () => {
    const existentes = [
      // Caso 1: nome em português + título original em inglês (ex: Vingadores / The Avengers)
      { tmdbId: 24428, imdbId: 'tt0848228', nomes: ['Os Vingadores', 'The Avengers'] },
      // Caso 2: títulos diferentes entre idiomas, mas mesmo IMDb ID (Cidade de Deus / City of God)
      { tmdbId: 598, imdbId: 'tt0317248', nomes: ['Cidade de Deus', 'Cidade de Deus'] },
      // Caso 3: apenas TMDB ID coincide (ex: moviedb_id do Cinemeta)
      { tmdbId: 550, imdbId: null, nomes: ['Clube da Luta'] },
      // Caso 4: apenas nome coincide (com variação de caixa/acento)
      { tmdbId: 999, imdbId: null, nomes: ['Vingadores'] },
    ]

    const metasImdb = [
      { id: 'tt0848228', type: 'movie', name: 'The Avengers', moviedb_id: 24428 },
      { id: 'tt0317248', type: 'movie', name: 'City of God' },
      { id: 'tt0137523', type: 'movie', name: 'Fight Club', moviedb_id: 550 },
      { id: 'tt9999999', type: 'movie', name: 'vingadores!' },
      { id: 'tt1111111', type: 'series', name: 'Série Ignorada' },
      { id: 'tt21357150', type: 'movie', name: 'Avengers: Doomsday' },
      // Duplicado dentro da própria resposta do IMDb
      { id: 'tt21357150', type: 'movie', name: 'Avengers: Doomsday' },
      { id: 'tt33764258', type: 'movie', name: 'The Odyssey' },
    ]

    const exclusivos = filtrarExclusivosImdb(metasImdb, existentes)
    expect(exclusivos.map(t => [t.id, t.nome, t.origem])).toEqual([
      ['tt21357150', 'Avengers: Doomsday', 'imdb'],
      ['tt33764258', 'The Odyssey', 'imdb'],
    ])
  })

  it('respeita o limite de itens retornados', () => {
    const metas = [
      { id: 'tt1000001', type: 'movie', name: 'Filme 1' },
      { id: 'tt1000002', type: 'movie', name: 'Filme 2' },
      { id: 'tt1000003', type: 'movie', name: 'Filme 3' },
    ]
    expect(filtrarExclusivosImdb(metas, [], 2).map(t => t.id)).toEqual(['tt1000001', 'tt1000002'])
  })
})
