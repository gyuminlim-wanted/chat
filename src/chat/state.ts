import { ChatStatus, Message } from "./types";

export class ChatState<TMessage extends Message> {
  private _messages: TMessage[];
  private _status: ChatStatus = "ready";
  private _error: Error | undefined;

  private messagesListeners: Set<() => void> = new Set();
  private statusListeners: Set<() => void> = new Set();
  private errorListeners: Set<() => void> = new Set();

  constructor(messages: TMessage[]) {
    this._messages = messages;
  }

  public get messages(): TMessage[] {
    return this._messages;
  }

  public set messages(messages: TMessage[]) {
    this._messages = messages;
    this.notifyMessagesChanged();
  }

  public get status(): ChatStatus {
    return this._status;
  }

  public set status(status: ChatStatus) {
    this._status = status;
    this.notifyStatusChanged();
  }

  public get error(): Error | undefined {
    return this._error;
  }

  public set error(error: Error | undefined) {
    this._error = error;
    this.notifyErrorChanged();
  }

  public pushMessage = (message: TMessage) => {
    this._messages = this._messages.concat(message);
    this.notifyMessagesChanged();
  };

  public replaceMessage = (id: string, message: TMessage) => {
    this._messages = this._messages.map((_message) =>
      _message.id === id ? { ..._message, ...message } : _message
    );

    this.notifyMessagesChanged();
  };

  private notifyMessagesChanged() {
    this.messagesListeners.forEach((listener) => listener());
  }

  public subscribeMessages(listener: () => void): () => void {
    this.messagesListeners.add(listener);

    return () => this.messagesListeners.delete(listener);
  }

  private notifyStatusChanged() {
    this.statusListeners.forEach((listener) => listener());
  }

  public subscribeStatus(listener: () => void): () => void {
    this.statusListeners.add(listener);

    return () => this.statusListeners.delete(listener);
  }

  private notifyErrorChanged() {
    this.errorListeners.forEach((listener) => listener());
  }

  public subscribeError(listener: () => void): () => void {
    this.errorListeners.add(listener);

    return () => this.errorListeners.delete(listener);
  }
}
