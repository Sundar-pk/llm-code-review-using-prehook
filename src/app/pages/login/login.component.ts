import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css'],
  standalone:false
})
export class LoginComponent {
  username = '';
  password = '';
  error = '';

  constructor(private auth: AuthService, public router: Router) {}

  submit() {
    this.error = '';
    if (!this.auth.login(this.username, this.password)) {
      this.error = 'Invalid username or password';
      return;
    }
    this.router.navigate(['/movies']);
  }
}