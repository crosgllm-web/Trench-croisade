import './style.css';
import { App } from './ui/app';

// Accessible depuis la console du navigateur pour le débogage : tc.board, tc.store…
(window as unknown as { tc: App }).tc = new App();
