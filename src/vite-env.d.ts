/// <reference types="vite/client" />

declare module "vanta/dist/vanta.clouds.min" {
  const factory: (options: Record<string, unknown>) => {
    resize?: () => void;
    destroy: () => void;
  };
  export default factory;
}

declare module "vanta/dist/vanta.clouds2.min" {
  const factory: (options: Record<string, unknown>) => {
    resize?: () => void;
    destroy: () => void;
  };
  export default factory;
}
