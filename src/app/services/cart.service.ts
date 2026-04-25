import { Injectable } from '@angular/core';
import { Movie } from './movie.service';

export interface CartItem {
  movie: Movie;
  slot: string;
  quantity: number;
  total: number;
}

@Injectable()
export class CartService {
  private items: CartItem[] = [];

  addToCart(movie: Movie, slot: string, quantity: number) {
    const existing = this.items.find(i => i.movie.id === movie.id && i.slot === slot);
    if (existing) {
      existing.quantity += quantity;
      existing.total = existing.quantity * movie.price;
    } else {
      this.items.push({ movie, slot, quantity, total: quantity * movie.price });
    }
  }

  getItems(): CartItem[] {
    return this.items;
  }

  getTotalItems(): number {
    return this.items.reduce((s, i) => s + i.quantity, 0);
  }

  getTotalAmount(): number {
    return this.items.reduce((s, i) => s + i.total, 0);
  }

  clearCart() {
    this.items = [];
  }
}