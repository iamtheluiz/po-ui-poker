import { Component } from '@angular/core';

@Component({
  selector: 'app-confetti',
  templateUrl: './confetti.component.html',
  styleUrl: './confetti.component.scss',
})
export class ConfettiComponent {
  private readonly colors = ['#576bb9', '#2f9e41', '#e8a317', '#c64840'];

  protected readonly pieces = Array.from({ length: 28 }, (_, index) => {
    const left = `${15 + Math.random() * 70}%`;
    const drift = `${(Math.random() - 0.5) * 40}vw`;
    const delay = `${Math.random() * 0.35}s`;
    const duration = `${1.5 + Math.random()}s`;
    const rotate = `${Math.random() * 720}deg`;
    const color = this.colors[index % this.colors.length];

    return {
      style: [
        `left:${left}`,
        `background:${color}`,
        `animation-delay:${delay}`,
        `animation-duration:${duration}`,
        `--drift:${drift}`,
        `--rotate:${rotate}`,
      ].join(';'),
    };
  });
}
