import type { DefFileira, Tipo } from '../types/catalogo'

// Ids numéricos são ids de gênero do TMDB (diferentes entre filme e série).
// generoImdb mapeia cada fileira de filmes ao gênero equivalente no catálogo IMDb (Cinemeta).
export const FILEIRAS: Record<Tipo, DefFileira[]> = {
  movie: [
    { id: 'populares', nome: 'Populares agora' },
    { id: '28', nome: 'Ação', generoImdb: 'Action' },
    { id: '35', nome: 'Comédia', generoImdb: 'Comedy' },
    { id: '18', nome: 'Drama', generoImdb: 'Drama' },
    { id: '878', nome: 'Ficção científica', generoImdb: 'Sci-Fi' },
    { id: '27', nome: 'Terror', generoImdb: 'Horror' },
    { id: '16', nome: 'Animação', generoImdb: 'Animation' },
    { id: '10749', nome: 'Romance', generoImdb: 'Romance' },
  ],
  tv: [
    { id: 'populares', nome: 'Populares agora' },
    { id: '10759', nome: 'Ação e aventura' },
    { id: '35', nome: 'Comédia' },
    { id: '18', nome: 'Drama' },
    { id: '10765', nome: 'Ficção científica e fantasia' },
    { id: '80', nome: 'Crime' },
    { id: '16', nome: 'Animação' },
    { id: '99', nome: 'Documentário' },
  ],
}
