// NotifyProvider.jsx
import { SnackbarProvider, useSnackbar } from "notistack";
import { createContext, useContext, useEffect } from "react";
import { SESSION_EXPIRED } from "../api/session";
import { CustomSnackbar } from "../ui/CustomSnackbar"; // 上記コンポーネント

const NotifyContext = createContext();
export const useNotify = () => useContext(NotifyContext);

const NotifyWrapper = ({ children }) => {
  const { enqueueSnackbar, closeSnackbar } = useSnackbar();

  const notify = (messageText, variant = "info", options = {}) => {
    enqueueSnackbar("", {
      content: (key) => (
        <CustomSnackbar
          key={key}
          message={messageText}
          variant={variant}
          action={options.action}
          onClose={() => closeSnackbar(key)}
        />
      ),
    });
  };

  useEffect(() => {
    const onExpired = () => notify("Your session has expired. Please sign in again.", "warning");
    window.addEventListener(SESSION_EXPIRED, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED, onExpired);
  });

  return (
    <NotifyContext.Provider value={{ notify }}>
      {children}
    </NotifyContext.Provider>
  );
};

export const NotifyProvider = ({ children }) => (
  <SnackbarProvider
    maxSnack={3}
    autoHideDuration={3000}
    anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
  >
    <NotifyWrapper>{children}</NotifyWrapper>
  </SnackbarProvider>
);
