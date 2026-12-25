import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;

  label?: string;

  full?: boolean;
}
interface State { error: Error | null; stack: string }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, stack: '' };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const stack = info.componentStack ?? '';
    this.setState({ stack });
    try {
      const rec = `[${new Date().toISOString()}] ${this.props.label ?? 'App'}: `
        + `${error?.message}\n${error?.stack ?? ''}\nKomponenten:${stack}`;
      localStorage.setItem('oura_last_error', rec);
    } catch {  }

    console.error('[ErrorBoundary]', this.props.label ?? 'App', error, stack);
  }

  private reset = (): void => this.setState({ error: null, stack: '' });

  render(): ReactNode {
    const { error, stack } = this.state;
    if (!error) return this.props.children;

    const details = `${String(error?.message ?? error)}\n\n`
      + `${(error?.stack ?? '').slice(0, 1600)}\n\n— Komponenten —${stack.slice(0, 900)}`;

    return (
      <div
        style={{
          padding: 14, margin: this.props.full ? 16 : '10px 0', borderRadius: 12,
          background: 'rgba(255,90,90,0.10)', border: '1px solid rgba(255,90,90,0.45)',
          color: 'var(--color-tx, #eaeaea)', fontSize: 13,
        }}
      >
        <div style={{ fontWeight: 700, marginBottom: 6 }}>
          ⚠️ Anzeige-Fehler{this.props.label ? ` · ${this.props.label}` : ''}
        </div>
        <div style={{ marginBottom: 8, opacity: 0.85 }}>
          Dieser Bereich konnte nicht dargestellt werden. Bitte diesen Text
          abfotografieren und an den Entwickler schicken:
        </div>
        <pre
          style={{
            whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 11, lineHeight: 1.4, maxHeight: 340, overflow: 'auto',
            background: 'rgba(0,0,0,0.28)', padding: 10, borderRadius: 8, margin: 0,
          }}
        >{details}</pre>
        <button
          onClick={this.reset}
          style={{
            marginTop: 10, padding: '6px 14px', borderRadius: 8, fontSize: 13,
            background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.25)',
            color: 'inherit',
          }}
        >Erneut versuchen</button>
      </div>
    );
  }
}
