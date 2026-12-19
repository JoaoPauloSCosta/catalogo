export default defineEventHandler(async (event) => {
  const q = validarBusca(getQuery(event).q)
  if (!q) return []

  const [{ results = [] }, buscaImdb] = await Promise.all([
    tmdb<{ results: any[] }>('/search/multi', { query: q, include_adult: 'false' }),
    imdb<{ metas?: any[] }>(`/catalog/movie/top/search=${encodeURIComponent(q)}.json`).catch(() => ({ metas: [] })),
  ])

  // A busca do TMDB não filtra por streaming: confere título a título e descarta os que não estão em nenhum no Brasil.
  // Para filmes, traz também o imdb_id na mesma chamada para evitar duplicar com o resultado do IMDb.
  const respostas = await Promise.allSettled(
    results.map((r) => {
      const tipo = validarTipo(r.media_type)
      if (tipo === 'movie') return tmdb(`/movie/${r.id}`, { append_to_response: 'watch/providers' })
      if (tipo === 'tv') return tmdb(`/tv/${r.id}/watch/providers`)
      return Promise.reject()
    }),
  )

  const provedores = respostas.map((resp, i) => {
    if (resp.status !== 'fulfilled') return undefined
    const wp = results[i].media_type === 'movie' ? resp.value['watch/providers'] : resp.value
    return extrairProvedores(wp)
  })

  const titulosTmdb = montarBusca(results, provedores)

  const extrasPorId = new Map<number, { imdbId?: string | null, originalTitle?: string | null }>()
  respostas.forEach((resp, i) => {
    const item = results[i]
    if (resp.status !== 'fulfilled' || item.media_type !== 'movie') return
    extrasPorId.set(item.id, {
      imdbId: resp.value.imdb_id ?? null,
      originalTitle: resp.value.original_title ?? item.original_title ?? null,
    })
  })

  const existentes = titulosTmdb
    .filter(t => t.tipo === 'movie')
    .map((t) => {
      const extra = extrasPorId.get(Number(t.id))
      return {
        tmdbId: Number(t.id),
        imdbId: extra?.imdbId ?? null,
        nomes: [t.nome, extra?.originalTitle],
      }
    })

  const titulosImdb = filtrarExclusivosImdb(buscaImdb.metas ?? [], existentes, 20)
  return [...titulosTmdb, ...titulosImdb]
})
