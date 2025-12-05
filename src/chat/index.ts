import { consumeStream } from "./consume-stream";
import { ChatState } from "./state";
import { BaseChatTransport } from "./transport";
import {
  Conversation,
  ChatStatus,
  InferMessageMetadata,
  Message,
  MessageChunk,
} from "./types";

type ChatOnCreatedCallback = (session: Conversation) => void;

type ChatOnDataCallback<TMessage extends Message> = (data: TMessage) => void;

type ChatOnErrorCallback = (error: Error) => void;

type ChatOnAbortCallback = () => void;

type ChatOnFinishCallback<TMessage extends Message> = (options: {
  message: TMessage;
  messages: TMessage[];
  isError: boolean;
  isAbort: boolean;
}) => void;

type ChatInit<TMessage extends Message> = {
  /**
   * @description 대화 고유 식별자
   */
  id?: string;

  /**
   * @description 대화에 포함된 메세지 목록
   */
  messages?: TMessage[];

  /**
   * @description 대화에서 메세지 상호작용 및 스트리밍 요청을 처리하는 인터페이스
   */
  transport: BaseChatTransport<TMessage>;

  /**
   * @description 대화가 생성되었을 때 실행될 콜백 함수
   */
  onCreated?: ChatOnCreatedCallback;

  /**
   * @description 메세지가 수신되었을 때 실행될 콜백 함수
   */
  onData?: ChatOnDataCallback<TMessage>;

  /**
   * @description 오류가 발생했을 때 실행될 콜백 함수
   */
  onError?: ChatOnErrorCallback;

  /**
   * @description 대화가 중단될 때 실행될 콜백 함수
   */
  onAbort?: ChatOnAbortCallback;

  /**
   * @description 대화가 종료되었을 때 실행될 콜백 함수
   */
  onFinish?: ChatOnFinishCallback<TMessage>;
};

export type RequestOptions = (
  | {
      trigger: "submit-message";
      text: string;
    }
  | {
      trigger: "resume-stream";
      messageId: string;
    }
) & {
  metadata?: unknown;
};

export class Chat<TMessage extends Message = Message> {
  private id?: string;
  private title?: string;
  private abortController?: AbortController;

  private state: ChatState<TMessage>;
  private transport: BaseChatTransport<TMessage>;

  private onCreated?: ChatInit<TMessage>["onCreated"];
  private onData?: ChatInit<TMessage>["onData"];
  private onError?: ChatInit<TMessage>["onError"];
  private onAbort?: ChatInit<TMessage>["onAbort"];
  private onFinish?: ChatInit<TMessage>["onFinish"];

  constructor({
    id,
    messages = [],
    transport,
    onCreated,
    onData,
    onError,
    onFinish,
  }: ChatInit<TMessage>) {
    this.id = id;
    this.state = new ChatState<TMessage>(messages);
    this.transport = transport;
    this.onCreated = onCreated;
    this.onData = onData;
    this.onError = onError;
    this.onFinish = onFinish;
  }

  public get status(): ChatStatus {
    return this.state.status;
  }

  public get lastMessage(): TMessage | undefined {
    return this.state.messages[this.state.messages.length - 1];
  }

  public subscribeMessages(listener: () => void): () => void {
    return this.state.subscribeMessages(listener);
  }

  public subscribeStatus(listener: () => void): () => void {
    return this.state.subscribeStatus(listener);
  }

  public subscribeError(listener: () => void): () => void {
    return this.state.subscribeError(listener);
  }

  private setStatus({
    status,
    error,
  }: {
    status: ChatStatus;
    error?: Error;
  }): void {
    if (this.status === status) {
      return;
    }

    this.state.status = status;
    this.state.error = error;
  }

  public async sendMessage(message: {
    text: string;
    messageId?: string;
    metadata?: InferMessageMetadata<TMessage>;
  }): Promise<void> {
    const { text, messageId, metadata } = message;

    const incoming = {
      metadata,
      parts: [{ type: "text", text }],
    } as Partial<TMessage>;

    if (messageId !== undefined) {
      const index = this.state.messages.findIndex((m) => m.id === messageId);

      if (index === -1) {
        throw new Error(`Message with id ${messageId} not found`);
      }

      if (this.state.messages[index].role !== "user") {
        throw new Error(`Message with id ${messageId} is not a user message`);
      }

      // 메세지 id 에 해당하는 메세지 이후 순서의 메세지들을 제거한다.
      this.state.messages = this.state.messages.slice(0, index + 1);

      // 메세지 재생성
      this.state.replaceMessage(messageId, {
        ...incoming,
        id: messageId,
        role: "user",
      } as TMessage);
    } else {
      // 새 메세지 생성
      this.state.pushMessage({
        ...incoming,
        id: generateId(),
        role: "user",
      } as TMessage);
    }

    this.title = text;

    await this.request({
      trigger: "submit-message",
      ...message,
    });
  }

  public async resumeStream(): Promise<void> {
    if (this.lastMessage == null) {
      return;
    }

    await this.request({
      trigger: "resume-stream",
      messageId: this.lastMessage.id,
    });
  }

  public stop(): void {
    if (this.status !== "submitted" && this.status !== "streaming") {
      return;
    }

    this.abortController?.abort();
  }

  private async request(options: RequestOptions): Promise<void> {
    this.setStatus({ status: "submitted" });

    let isError = false;
    let isAbort = false;

    this.abortController = new AbortController();

    try {
      if (this.id == null) {
        if (this.title == null) {
          throw new Error("Title is required to create a new conversation");
        }

        const conversation = await this.transport.createConversation({
          title: this.title,
        });

        this.onCreated?.(conversation);
        this.id = conversation.id;
      }

      let stream: ReadableStream<MessageChunk<TMessage>> | undefined;

      if (options.trigger === "resume-stream") {
        stream = await this.transport.reconnectToStream({
          id: this.id,
          metadata: options.metadata,
        });
      } else {
        const connect = await this.transport.sendMessage({
          id: this.id,
          text: options.text,
          metadata: options.metadata,
          abortSignal: this.abortController?.signal,
        });

        if (connect == null) {
          this.setStatus({ status: "ready" });
          return;
        }

        stream = connect;
      }

      await consumeStream({
        stream: stream.pipeThrough(
          new TransformStream({
            transform: (chunk, controller) => {
              this.setStatus({ status: "streaming" });

              this.state.pushMessage(chunk.data);

              this.onData?.(chunk.data);

              controller.enqueue(chunk);
            },
          })
        ),
        onError: (error) => {
          throw error;
        },
      });

      this.setStatus({ status: "ready" });
    } catch (error) {
      if (error.name === "AbortError") {
        this.setStatus({ status: "ready" });
        this.onAbort?.();
        isAbort = true;
        return;
      }

      isError = true;

      if (this.onError && error instanceof Error) {
        this.onError(error);
      }

      this.setStatus({ status: "error", error });
    } finally {
      this.onFinish?.({
        message: this.lastMessage!,
        messages: this.state.messages,
        isError,
        isAbort,
      });

      this.abortController = undefined;
    }
  }
}
