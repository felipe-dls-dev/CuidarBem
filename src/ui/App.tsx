// Estrutura da aplicação: cabeçalho, faixa de privacidade e a tela da rota atual.

import { useRoute, href } from './router';
import { Home } from './screens/Home';
import { MotherScreen } from './screens/MotherScreen';
import { BabyScreen } from './screens/BabyScreen';
import { ImportScreen } from './screens/ImportScreen';
import { DataScreen } from './screens/DataScreen';
import { Empty } from './components';
import { ErrorBoundary } from './ErrorBoundary';

export function App() {
  const route = useRoute();
  const section = route.name === 'import' ? 'import' : route.name === 'data' ? 'data' : 'home';
  return (
    <>
      <header className="app-header">
        <div className="inner">
          <a className="brand" href={href.home}>
            <img src="icon.svg" alt="" />
            Cuidar Bem
          </a>
          <nav className="nav" aria-label="Principal">
            <a href={href.home} aria-current={section === 'home' ? 'page' : undefined}>Pacientes</a>
            <a href={href.import} aria-current={section === 'import' ? 'page' : undefined}>Importar do Crescer Bem</a>
            <a href={href.data} aria-current={section === 'data' ? 'page' : undefined}>Dados e cópia de segurança</a>
          </nav>
        </div>
      </header>
      <div className="privacy-strip">
        <div className="inner">Os dados ficam só neste navegador, neste computador. Nada é enviado pela internet. Faça cópias de segurança com frequência.</div>
      </div>
      <main>
        <ErrorBoundary resetKey={JSON.stringify(route)}>
        {route.name === 'home' && <Home />}
        {route.name === 'mother' && <MotherScreen id={route.id} tab={route.tab} report={route.report} />}
        {route.name === 'baby' && <BabyScreen id={route.id} tab={route.tab} report={route.report} />}
        {route.name === 'import' && <ImportScreen />}
        {route.name === 'data' && <DataScreen />}
        {route.name === 'notfound' && (
          <Empty>
            Página não encontrada. <a href={href.home}>Voltar aos pacientes</a>
          </Empty>
        )}
        </ErrorBoundary>
      </main>
    </>
  );
}
