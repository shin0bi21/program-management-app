import type { ComponentType, PropsWithChildren, ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, type RenderOptions } from '@testing-library/react';
import ModalProvider from '../common/components/Modal/ModalProvider';
import useOpenModal from '../common/components/Modal/hooks/useOpenModal';

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

export function createQueryClientWrapper(queryClient: QueryClient) {
  return function QueryClientWrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={queryClient}><ModalProvider>{children}</ModalProvider></QueryClientProvider>;
  };
}

/** Opens an instance through its public entry point for domain-specific assertions. */
export function renderOpenModal<Props extends object>(component: ComponentType<Props>, props: NoInfer<Props>) {
  const rendered = renderWithQueryClient(<Opener />);
  fireEvent.click(screen.getByRole('button', { name: 'Open modal' }));
  return rendered;

  function Opener() {
    const openModal = useOpenModal();
    return <button type="button" onClick={() => openModal(component, props)}>Open modal</button>;
  }
}

export function renderWithQueryClient(
  ui: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>,
) {
  const queryClient = createTestQueryClient();

  return {
    queryClient,
    ...render(ui, {
      ...options,
      wrapper: createQueryClientWrapper(queryClient),
    }),
  };
}
