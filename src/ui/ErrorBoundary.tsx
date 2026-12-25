// Evita tela em branco: se uma tela falhar, mostra o problema e um caminho de volta. Os dados não são afetados.

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Só no console do próprio navegador: nada é enviado para fora.
    console.error('Falha na tela:', error.message, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey: string }): void {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card stack" role="alert">
        <h2>Não foi possível mostrar esta tela</h2>
        <p>Os dados gravados não foram alterados. Volte aos pacientes e tente de novo; se continuar, faça uma cópia de segurança e avise quem mantém o app.</p>
        <p className="small muted">Detalhe técnico: {this.state.error.message}</p>
        <div><a className="btn primary" href="#/">Voltar aos pacientes</a></div>
      </div>
    );
  }
}
