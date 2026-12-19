import type { Tipo } from '#shared/types/catalogo'

export const useTituloAberto = () => useState<{ tipo: Tipo, id: number | string } | null>('tituloAberto', () => null)
