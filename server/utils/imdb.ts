// Única porta de saída para os dados do IMDb (via Cinemeta). Respostas ficam 6h em cache; erros não são guardados.
const BASE_IMDB = 'https://v3-cinemeta.strem.io'

const buscar = defineCachedFunction(
  async (caminho: string) => {
    try {
      return await $fetch<any>(`${BASE_IMDB}${caminho}`, { timeout: 8000 })
    }
    catch (e: any) {
      if (e?.statusCode === 404) throw createError({ statusCode: 404, message: 'Não encontrado no IMDb.' })
      throw createError({ statusCode: 502, message: 'Não foi possível consultar o IMDb.' })
    }
  },
  { name: 'imdb', maxAge: 60 * 60 * 6 },
)

export function imdb<T = any>(caminho: string): Promise<T> {
  return buscar(caminho) as Promise<T>
}
