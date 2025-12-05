type ConsumeStreamOptions<T> = {
  stream: ReadableStream<T>;
  onError?: (error: Error) => void;
};

export const consumeStream = async <T>({
  stream,
  onError,
}: ConsumeStreamOptions<T>): Promise<void> => {
  const reader = stream.getReader();

  try {
    while (true) {
      const { done } = await reader.read();

      if (done) {
        break;
      }
    }
  } catch (error) {
    onError?.(error as Error);
  } finally {
    reader.releaseLock();
  }
};
