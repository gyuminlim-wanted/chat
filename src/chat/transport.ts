import createJsonParser from "./parser";
import { Conversation, Message, MessageChunk } from "./types";

export type CreateConversationTransportOptions = {
  title: string;
};

export type SendMessageTransportOptions<TMetadata = unknown> = {
  id: string;
  text: string;
  metadata: TMetadata | undefined;
  abortSignal: AbortSignal | undefined;
};

export type ReconnectToStreamTransportOptions<TMetadata = unknown> = {
  id: string;
  metadata: TMetadata | undefined;
};

export abstract class BaseChatTransport<TMessage extends Message = Message> {
  abstract createConversation(
    options: CreateConversationTransportOptions
  ): Promise<Conversation>;

  abstract sendMessage(
    options: SendMessageTransportOptions
  ): Promise<ReadableStream<MessageChunk<TMessage>> | undefined>;

  abstract reconnectToStream(
    options: ReconnectToStreamTransportOptions
  ): Promise<ReadableStream<MessageChunk<TMessage>>>;

  protected processStream(
    stream: ReadableStream<Uint8Array<ArrayBuffer>>
  ): ReadableStream<MessageChunk<TMessage>> {
    const parse = createJsonParser();

    return stream.pipeThrough(new TextDecoderStream()).pipeThrough(
      new TransformStream<string, MessageChunk<TMessage>>({
        transform: (chunks, controller) => {
          for (const chunk of parse(chunks)) {
            controller.enqueue(chunk);
          }
        },
      })
    );
  }
}
