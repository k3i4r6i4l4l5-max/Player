import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
const backend = "http://127.0.0.1:8765";
export default defineConfig({
  base: "./",
  // A single classic script also works over file:// with the IndexedDB library.
  build: {
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: { output: { format: "iife", inlineDynamicImports: true } },
  },
  plugins: [react(), {
    name: "local-file-entry",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        return html.replace('type="module"', 'defer').replaceAll(' crossorigin', '');
      },
    },
  }],
  server: {
    proxy: Object.fromEntries(
      ["/api", "/media", "/covers"].map((path) => [
        path,
        {
          target: backend,
          changeOrigin: true,
          configure(proxy) {
            proxy.on("proxyReq", (request, original) => {
              if (original.headers.origin === "http://" + original.headers.host)
                request.setHeader("Origin", backend);
            });
          },
        },
      ]),
    ),
  },
});
