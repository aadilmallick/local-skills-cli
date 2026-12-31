import type { OptionSpec } from "../args.ts";
import { Command, type CommandContext } from "../command.ts";
import { UsageError } from "../errors.ts";
import { guiAction } from "../gui.ts";
import page from "../page.html" with { type: "text" };

const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "connect-src 'self'",
  "img-src data:",
  "frame-ancestors 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

export class GuiCommand extends Command {
  readonly name = "gui";
  readonly summary = "Open a local web UI for skills, links and SKILL.md";
  override readonly usage = "local-skills gui [options]";
  override readonly details =
    "Serves a local web page on 127.0.0.1. The page can list skills, read SKILL.md, add, validate, link, unlink and remove skills. The URL includes a one-time token; nothing is uploaded.";
  override readonly examples = ["local-skills gui", "local-skills gui --port 4310"];
  override readonly options: OptionSpec[] = [
    {
      name: "port",
      type: "string",
      placeholder: "<port>",
      description: "Port to listen on (default 0 picks a free port)",
    },
  ];

  async execute(ctx: CommandContext) {
    const portText = ctx.args.string("port") ?? "0";
    const port = Number(portText);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      throw new UsageError(
        `Invalid port "${portText}".`,
        "Pass a number between 0 and 65535.",
      );
    }
    const token = crypto.randomUUID();
    let origin = "";
    let busy = false;
    const headers = {
      "Cache-Control": "no-store",
      "Content-Security-Policy": CSP,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    };
    const deny = () => new Response(null, { status: 403, headers });

    const server = Deno.serve({
      hostname: "127.0.0.1",
      port,
      onListen(listening) {
        origin = "http://127.0.0.1:" + listening.port;
        ctx.stdout(origin + "/#" + token + "\n");
      },
    }, async (req) => {
      if (req.headers.get("host") !== origin.slice(7)) return deny();
      const url = new URL(req.url);
      if (req.method === "GET" && url.pathname === "/") {
        return new Response(page, {
          headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
        });
      }
      if (
        req.method !== "POST" || url.pathname !== "/" ||
        req.headers.get("origin") !== origin ||
        req.headers.get("authorization") !== token
      ) return deny();
      if (busy) {
        return Response.json({ error: "Busy. Try again." }, { status: 429, headers });
      }
      busy = true;
      try {
        const body = await req.json();
        const data = await guiAction(ctx.store, body);
        return Response.json(data, { headers });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return Response.json({ error: message }, { status: 400, headers });
      } finally {
        busy = false;
      }
    });
    await server.finished;
    return { data: undefined, text: "" };
  }
}
