export default defineEventHandler(async (event) => {
  const tipo = validarTipo(getRouterParam(event, 'tipo'))
  const rawId = getRouterParam(event, 'id')
  if (!tipo) throw createError({ statusCode: 400, message: 'Título inválido.' })

  const idImdb = tipo === 'movie' ? validarIdImdb(rawId) : null
  if (idImdb) {
    const { meta } = await imdb<{ meta?: any }>(`/meta/movie/${idImdb}.json`)
    if (!meta) throw createError({ statusCode: 404, message: 'Não encontrado no IMDb.' })
    return paraDetalhesImdb(meta)
  }

  const id = validarId(rawId)
  if (!id) throw createError({ statusCode: 400, message: 'Título inválido.' })

  const raw = await tmdb(`/${tipo}/${id}`, {
    append_to_response: 'credits,videos,watch/providers',
    include_video_language: 'pt,en',
  })
  return paraDetalhes(raw, tipo)
})
