export type ChatContent = Record<string, unknown>;

export type ChatStatus = "ready" | "submitted" | "streaming" | "error";

export type Conversation = {
  id: string;
  title: string;
};

export type Tool<TInput, TOutput, TName extends string = string> = {
  name: TName;
  needsApproval?: boolean;
  execute?: (input: TInput) => Promise<TOutput>;
};

export type TextPart = {
  type: "text";
  text: string;
};

export type ToolCallPart<TTools extends Tool<any, any>[]> =
  TTools extends (infer T)[]
    ? T extends Tool<any, any>
      ? {
          type: "tool-call";
          id: string;
          name: T["name"];
          input?: InferToolInput<T>;
          // state: ToolCallState;
          approval?: {
            id: string;
            needsApproval: boolean;
            approved?: boolean;
          };
          output?: InferToolOutput<T>;
        }
      : never
    : never;

export type MessagePart<TTools extends Tool<any, any>[] = Tool<any, any>[]> =
  | TextPart
  | ToolCallPart<TTools>;

export type Message<
  TMetadata = unknown,
  TTools extends Tool<any, any>[] = Tool<any, any>[]
> = {
  id: string;
  role: "user" | "assistant";
  metadata?: TMetadata;
  parts: MessagePart<TTools>[];
};

export type Stream<T = unknown> = {
  event?: string;
  retry?: number;
  id?: string;
  data: T;
};

export type MessageChunk<TMessage extends Message = Message> = Stream<TMessage>;

export type InferToolInput<TTool extends Tool<any, any>> = TTool extends Tool<
  infer TInput,
  any
>
  ? TInput
  : never;

export type InferToolOutput<TTool extends Tool<any, any>> = TTool extends Tool<
  any,
  infer TOutput
>
  ? TOutput
  : never;

export type InferMessageMetadata<TMessage extends Message> =
  TMessage extends Message<infer TMetadata> ? TMetadata : unknown;
