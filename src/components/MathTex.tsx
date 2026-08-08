import katex from 'katex';
import { useMemo } from 'react';

interface Props {
  children: string;
  block?: boolean;
}

/** Inline TeX: <M>{'l\\ddot\\theta'}</M> */
export function M({ children, block = false }: Props) {
  const html = useMemo(
    () =>
      katex.renderToString(children, {
        displayMode: block,
        throwOnError: false,
        strict: false,
      }),
    [children, block],
  );
  return (
    <span
      className={block ? 'katex-block' : undefined}
      // eslint-disable-next-line react-dom/no-dangerously-set-innerhtml
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** Display equation in a highlighted rail. */
export function Eq({ children, plain = false }: { children: string; plain?: boolean }) {
  return (
    <div className={plain ? 'eq plain' : 'eq'}>
      <M block>{children}</M>
    </div>
  );
}
