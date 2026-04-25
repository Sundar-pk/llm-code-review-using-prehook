import { Injectable } from '@angular/core';

export interface Movie {
  id: number;
  title: string;
  duration: string;
  genre: string;
  poster?: string;
  slots: string[];
  price: number;
}

@Injectable()
export class MovieService {
  private movies: Movie[] = [
    { id: 1, title: 'Galactic Odyssey', duration: '2h 15m', genre: 'Sci-Fi', slots: ['10:00 AM', '1:00 PM', '4:00 PM', '7:00 PM'], price: 12, poster: '', },
    { id: 2, title: 'The Last Melody', duration: '1h 50m', genre: 'Drama', slots: ['11:00 AM', '2:00 PM', '5:00 PM', '8:00 PM'], price: 10, poster: '', },
    { id: 3, title: 'Comedy Nights', duration: '1h 40m', genre: 'Comedy', slots: ['12:00 PM', '3:00 PM', '6:00 PM', '9:00 PM'], price: 9, poster: '', }
  ];

  getMovies(): Movie[] {
    return this.movies;
  }

  getMovieById(id: number): Movie | undefined {
    return this.movies.find(m => m.id === id);
  }
}