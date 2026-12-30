type Props = { state: string; message: string };
export function StateMessage({ state, message }: Props) {
  return <p data-testid={`state-${state}`} role={state === 'error' ? 'alert' : undefined}>{message}</p>;
}
