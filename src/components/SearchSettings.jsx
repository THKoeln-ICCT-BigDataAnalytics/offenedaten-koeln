import { useEffect, useState } from "react";

export default function SearchSettings({ id, apiKey, setApiKey, topK, setTopK, rerankerEnabled, setRerankerEnabled, onClose }) {
  const [topKInput, setTopKInput] = useState(String(topK ?? 1));

  useEffect(() => {
    setTopKInput(String(topK ?? 1));
  }, [topK]);

  const commitTopK = (value) => {
    const number = Number(value);

    if (value === "" || Number.isNaN(number) || number < 1) {
      setTopK(1);
      setTopKInput("1");
      return;
    }

    setTopK(number);
    setTopKInput(String(number));
  };

  return (
    <section className="settings-popover" id={id} aria-labelledby={`${id}-title`}>
      <div className="settings-header">
        <h2 id={`${id}-title`} className="h5">Sucheinstellungen</h2>
        <button type="button" className="btn btn-outline btn-icon" aria-label="Einstellungen schließen" onClick={onClose}>
          <i className="bi bi-x-lg" aria-hidden="true"></i>
        </button>
      </div>
      <div className="settings-fields">
        <label className="settings-field">
          API-Key
          <input
            type="password"
            className="form-control"
            placeholder="API-Key eingeben"
            autoComplete="off"
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              try {
                sessionStorage.setItem("thki_api_key", e.target.value);
              } catch {
                // sessionStorage nicht verfügbar – Key gilt nur bis zum Neuladen.
              }
            }}
          />
        </label>

        <label className="settings-field settings-field-small">
          Top-K
          <input
            type="number"
            className="form-control"
            min="1"
            value={topKInput}
            onFocus={(e) => e.target.select()}
            onBlur={(e) => commitTopK(e.target.value)}
            onChange={(e) => {
              const value = e.target.value;
              setTopKInput(value);

              if (value === "") return;

              const number = Number(value);

              if (Number.isNaN(number)) return;

              if (number < 1) {
                setTopK(1);
                return;
              }

              setTopK(number);
            }}
          />
        </label>

        <label className="switch-row">
          <input type="checkbox" role="switch" checked={rerankerEnabled} onChange={(e) => setRerankerEnabled(e.target.checked)} />
          <span className="switch-slider" aria-hidden="true"></span>
          <span>Reranker aktivieren</span>
        </label>
      </div>
    </section>
  );
}
