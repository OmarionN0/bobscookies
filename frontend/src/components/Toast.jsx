import { useEffect } from "react";

// toast is the message to show
// onClose is called when the toast disappears
function Toast({ message, onClose }) {

  // automatically disappears after 3 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, 3000);

    // cleanup — clears timer if component unmounts early
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="toast">
      <p>{message}</p>
    </div>
  );
}

export default Toast;