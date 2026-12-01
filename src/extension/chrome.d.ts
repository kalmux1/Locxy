declare const chrome: {
  runtime: {
    id?: string;
    lastError?: { message?: string };
    sendMessage: (message: unknown, callback?: (response: any) => void) => void;
    onMessage: {
      addListener: (
        cb: (
          request: any,
          sender: unknown,
          sendResponse: (response?: any) => void
        ) => boolean | void
      ) => void;
    };
  };
  tabs: {
    query: (
      queryInfo: { active?: boolean; currentWindow?: boolean },
      callback?: (tabs: Array<{ id?: number; url?: string; title?: string }>) => void
    ) => Promise<Array<{ id?: number; url?: string; title?: string }>>;
    create: (createProperties: { url: string }) => void;
    sendMessage: (
      tabId: number,
      message: unknown,
      callback?: (response: any) => void
    ) => void;
  };
  storage: {
    local: {
      get: (keys: string[], cb: (res: Record<string, any>) => void) => void;
      set: (items: Record<string, any>, cb?: () => void) => void;
    };
    session: {
      get: (keys: string[], cb: (res: Record<string, any>) => void) => void;
      set: (items: Record<string, any>, cb?: () => void) => void;
      clear: (cb?: () => void) => void;
    };
  };
  alarms: {
    create: (name: string, info: { delayInMinutes: number }) => void;
    clear: (name: string, cb?: () => void) => void;
  };
};