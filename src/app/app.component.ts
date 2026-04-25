import { Component } from '@angular/core';
import { CartService } from './services/cart.service';
import { Router } from '@angular/router';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  standalone:false
})
export class AppComponent {
  title = 'movie-theatre-app';

  constructor(
    public cart: CartService, 
    public router: Router,
    public auth: AuthService
  ) {}

  logout() {
    this.cart.clearCart();
    this.auth.logout();
  }

  isLoggedIn(): boolean {
    return this.auth.isAuthenticated();
  }
}
