import Persiana from "./Persiana.jsx";

export default function App() {
  return (
    <main className="pagina">
      <h1>Bienvenido</h1>
      <p className="subtitulo">Toca el sol para ver cómo está el día.</p>

      {/* El trigger puede ser cualquier imagen, texto o componente */}
      <Persiana
        trigger={
          <span className="trigger-contenido">
            <img src="/sol.svg" alt="" width="56" height="56" />
            <span>¿Cómo está el día?</span>
          </span>
        }
      />
    </main>
  );
}
