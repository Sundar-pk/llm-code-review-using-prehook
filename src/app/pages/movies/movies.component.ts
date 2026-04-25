import { Component, OnInit } from '@angular/core';
import { MovieService, Movie } from '../../services/movie.service';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-movies',
  templateUrl: './movies.component.html',
  styleUrls: ['./movies.component.css'],
  standalone:false
})
export class MoviesComponent implements OnInit {
  movies: Movie[] = [];
  selectedMovie?: Movie;
  selectedSlot: string | null = null;
  quantity = 1;

  constructor(private movieService: MovieService, public cart: CartService) {}

  ngOnInit() {
    this.movies = this.movieService.getMovies();
  }

  selectMovie(movie: Movie) {
    this.selectedMovie = movie;
    this.selectedSlot = movie.slots[0] || null;
    this.quantity = 1;
  }

  addToCart() {
    if (!this.selectedMovie || !this.selectedSlot || this.quantity < 1) return;
    this.cart.addToCart(this.selectedMovie, this.selectedSlot, this.quantity);
    // reset selection
    this.selectedMovie = undefined;
    this.selectedSlot = null;
    this.quantity = 1;
  }

  removeAll() {
    this.cart.clearCart();
  }
}