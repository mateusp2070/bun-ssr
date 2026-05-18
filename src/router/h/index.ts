export type HFunction<Props extends Record<string, any>> = (data: {
  props: Props;
  children: HNode[];
}) => HNode;

export interface HElement<Props extends Record<string, any>> {
  tag: string | HFunction<Props>;
  props: Props;
  children: HNode[];
}

export type HNode =
  | HElement<any>
  | { html: string | number }
  | { content: string | number }
  | { fragment: HNode[] }
  | null
  | undefined;

export function h<Props extends Record<string, any> = {}>(
  tag: string | HFunction<Props>,
  props: Props,
  ...children: (HNode | HNode[])[]
): HNode {
  return {
    tag,
    props,
    children: children.flat(),
  };
}
