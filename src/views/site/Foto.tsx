import { FOTOS_PADRAO } from "../../db/cursos";

/** "formadora" é vertical: serve ao mosaico da home, não como capa de curso. */
export type NomeFoto = (typeof FOTOS_PADRAO)[number] | "formadora";

type PropsFoto = {
  nome: NomeFoto;
  /** Descrição para leitores de tela; "" quando a foto é decorativa. */
  alt: string;
  /** Atributo sizes do srcset (ex.: "(min-width: 861px) 33vw, 100vw"). */
  sizes: string;
  class?: string;
  /** "eager" só para a primeira dobra (topo). */
  carregamento?: "lazy" | "eager";
};

/**
 * Foto de public/img/fotos/ com versões de 800 e 1600 px em WebP e JPEG
 * (geradas por `npm run assets`).
 */
export function Foto({ nome, alt, sizes, class: classe, carregamento = "lazy" }: PropsFoto) {
  const base = `/img/fotos/${nome}`;
  return (
    <picture>
      <source type="image/webp" srcset={`${base}-800.webp 800w, ${base}-1600.webp 1600w`} sizes={sizes} />
      <img
        src={`${base}-800.jpg`}
        srcset={`${base}-800.jpg 800w, ${base}-1600.jpg 1600w`}
        sizes={sizes}
        alt={alt}
        class={classe}
        loading={carregamento}
        decoding="async"
      />
    </picture>
  );
}

/** Foto padrão (estável) para um curso sem capa. */
export function fotoPadrao(cursoId: number): NomeFoto {
  return FOTOS_PADRAO[cursoId % FOTOS_PADRAO.length]!;
}

/** Capa enviada pelo painel ou, sem ela, a foto padrão do curso. */
export function CapaCurso(props: {
  curso: { id: number; capa_chave: string | null };
  sizes: string;
  class?: string;
  carregamento?: "lazy" | "eager";
}) {
  const { curso, sizes, carregamento = "lazy" } = props;
  if (curso.capa_chave) {
    return (
      <img
        src={`/arquivos/${curso.capa_chave}`}
        alt=""
        class={props.class}
        loading={carregamento}
        decoding="async"
      />
    );
  }
  return <Foto nome={fotoPadrao(curso.id)} alt="" sizes={sizes} class={props.class} carregamento={carregamento} />;
}
