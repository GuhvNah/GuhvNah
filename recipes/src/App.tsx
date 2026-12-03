import { useCallback, useState } from "react";
import { useRoute } from "./lib/store";
import { RecipeList } from "./components/RecipeList";
import { RecipeDetail } from "./components/RecipeDetail";
import { RecipeEdit } from "./components/RecipeEdit";
import { PdfViewer } from "./components/PdfViewer";

export default function App() {
  const route = useRoute();
  const [toast, setToast] = useState<string | null>(null);
  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  }, []);

  return (
    <>
      {route.name === "list" && <RecipeList notify={notify} />}
      {route.name === "recipe" && <RecipeDetail id={route.id} notify={notify} />}
      {route.name === "edit" && <RecipeEdit id={route.id} />}
      {route.name === "pdf" && <PdfViewer id={route.id} />}
      {toast && (
        <div className="toast" role="status" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}
    </>
  );
}
