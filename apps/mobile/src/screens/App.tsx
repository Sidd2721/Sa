import { firstRequiredRoute, type GateState } from '../routes/routeGuard';

const demoState: GateState = { signedIn: false, consentCurrent: false, profileComplete: false, under18: false, guardianConfirmed: false, status: 'pending', remindersExplained: false };

export function App() {
  const route = firstRequiredRoute(demoState);
  return <main data-testid="app-state"><h1>Sadhana</h1><p data-testid={`screen-${route}`}>{route}</p></main>;
}
