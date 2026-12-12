declare module "heic-convert" {
  interface Options {
    buffer: Buffer | ArrayBuffer;
    format: "JPEG" | "PNG";
    quality?: number;
  }
  function convert(options: Options): Promise<ArrayBuffer>;
  export default convert;
}
