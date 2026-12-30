/** Stub para tests unitarios en Node: el runtime real importa `cloudflare:workers`. */
export class DurableObject {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
}
