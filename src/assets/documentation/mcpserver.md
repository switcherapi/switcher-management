#### Overview
* * *

**Switcher MCP Server** exposes [Switcher API](https://github.com/switcherapi/switcher-api) feature flags to MCP-capable AI assistants (Claude Desktop, VS Code, GitHub Copilot CLI, etc.) as a set of MCP tools. It authenticates on behalf of a real Switcher API user/admin using an OAuth 2.1 Authorization Code + PKCE flow with Dynamic Client Registration, so no client secret is ever stored or shared.

Toggling feature flags is not supported by this MCP Server for security and consistency reasons.

#### Getting Started
* * *

##### Streamable HTTP transport

The MCP client (VS Code, Claude, etc.) performs the OAuth flow itself, **on the user's machine**, when it registers/connects to the MCP server.

1. The client calls `/mcp` without a token and receives a `401` challenge whose `resource_metadata` points to the server's protected-resource metadata.
2. The metadata advertises switcher-api as the authorization server. The client discovers its OAuth metadata and dynamically registers via `POST /oauth/register` (public, PKCE-only client).
3. The client opens the consent page in the user's browser (switcher-management's `/oauth/consent`), which happens during MCP registration.
4. The client exchanges the code for tokens via `POST /oauth/token` and sends the access token as a bearer token on every MCP request. The server forwards it to switcher-api, which validates it and its scopes.

If the token is rejected (e.g. consent revoked), tool calls fail with an error asking you to re-authorize the MCP client. Set `SWITCHER_MCP_PUBLIC_URL` when the server is reachable through a different URL than `http://<host>:<port>`.

##### Stdio transport

The server is a local subprocess of the client, so it runs the authorization flow itself. When a tool call needs a Switcher API token and none is cached (or the cached one can't be refreshed), it runs the browser-based flow before retrying the call — the browser is **not** opened eagerly on server startup. That flow:

1. Discovers switcher-api's OAuth metadata from `GET {SWITCHER_API_URL}/.well-known/oauth-authorization-server`.
2. Dynamically registers itself as an OAuth client via `POST /oauth/register` (no client secret — a public, PKCE-only client) and persists the issued `client_id` locally.
3. Opens your default browser (the server runs on your machine) to switcher-management's consent screen so you can log in (if needed) and approve access.
4. Receives the authorization code on a local loopback callback (`http://127.0.0.1:<port>/callback`) and exchanges it for an access/refresh token pair via `POST /oauth/token`.

In stdio mode, credentials (client id, tokens, expiry) are cached at `~/.switcher-mcp/credentials.json` (file permissions restricted to the current user on POSIX systems) and refreshed automatically using the rotating refresh token. If the refresh token itself expires, the next tool call will reopen the browser to re-authorize automatically; if you never complete the consent step, the authorization attempt times out and the tool call fails with an error telling you to retry.

You can revoke access at any time from switcher-management's **Settings → Authorized Apps** page.

##### Scopes

The server requests `config:read config:write` when authorizing (`config:write` is needed by tools that create feature flags). Clients authorized before `config:write` was introduced hold read-only tokens: write calls fail with `403 insufficient_scope`, and you must re-authorize (revoke the app in **Authorized Apps** or clear `~/.switcher-mcp/credentials.json` in stdio mode) to grant the new scope.

* * *
#### Running the Server

Configure the target switcher-api instance via the `SWITCHER_API_URL` environment variable or the `--api-url` CLI flag (defaults to `http://127.0.0.1:3000`).

##### Stdio Transport

For the default stdio transport:

```bash
pipenv run python -m switcher_mcp_server.server --api-url https://switcherapi.com/api
```

##### Streamable HTTP Transport (embedded uvicorn - single worker)

For a hosted/remote MCP server:

```bash
pipenv run python -m switcher_mcp_server.server --transport streamable-http --host 0.0.0.0 --port 8000
```

The server will be reachable at `http://<host>:<port>/mcp`.

##### Streamable HTTP Transport (external uvicorn - multiple workers)

For containerized/production deployments that need custom TLS certificates or multiple workers, run `switcher_mcp_server.asgi:create_app` with your own uvicorn process instead (the `--factory` flag is required, since the app is built from a factory function):

```bash
pipenv run uvicorn switcher_mcp_server.asgi:create_app \
  --factory \
  --host 0.0.0.0 \
  --port 8443 \
  --ssl-certfile=/etc/certs/ca.crt \
  --ssl-keyfile=/etc/certs/ca.key \
  --workers 4
```

If the target switcher-api instance is also served under that certificate, set `SWITCHER_API_CERT_PATH` to the same cert file so outbound requests verify against it instead of the default CA bundle:

```bash
export SWITCHER_API_CERT_PATH=/etc/certs/ca.crt
```

* * *
#### Configuration

| Variable                        | CLI flag              | Default                            | Description                                                        |
|----------------------------------|------------------------|-------------------------------------|----------------------------------------------------------------------|
| `SWITCHER_API_URL`               | `--api-url`            | `http://127.0.0.1:3000`             | Base URL of the target switcher-api instance                         |
| `SWITCHER_API_INTERNAL_URL`      | `--api-internal-url`   | unset (uses `SWITCHER_API_URL`)     | Internal switcher-api URL used only for server-side tool requests    |
| `SWITCHER_API_CERT_PATH`         | —                      | unset                                | Path to the TLS certificate for Switcher API                         |
| `SWITCHER_MCP_TRANSPORT`         | `--transport`          | `stdio`                             | `stdio` or `streamable-http`                                          |
| `SWITCHER_MCP_HOST`              | `--host`               | `0.0.0.0`                           | Bind host for the streamable HTTP transport                          |
| `SWITCHER_MCP_PORT`              | `--port`               | `8000`                              | Bind port for the streamable HTTP transport                          |
| `SWITCHER_MCP_PUBLIC_URL`        | `--public-url`         | `http://<host>:<port>`              | Externally reachable MCP URL used as the OAuth resource identifier (streamable HTTP only) |
| `SWITCHER_MCP_CREDENTIALS_PATH`  | —                      | `~/.switcher-mcp/credentials.json`  | Override the persisted OAuth credentials cache location              |

CLI flags take precedence over environment variables.

##### Internal API URL (hosted deployments)

`SWITCHER_API_URL` is the **public** URL: it is used for OAuth issuer discovery, authorization, token and refresh requests. Optionally, `SWITCHER_API_INTERNAL_URL` points MCP server-to-API tool requests at an internal endpoint (e.g. a Kubernetes service), bypassing the public ingress. The internal URL is never advertised to OAuth clients. When unset, tool requests use `SWITCHER_API_URL`.

```yaml
env:
  - name: SWITCHER_API_URL
    value: https://switcherapi.com/api
  - name: SWITCHER_API_INTERNAL_URL
    value: http://switcher-api.switcherapi.svc.cluster.local:3000
```

* * *
#### MCP Client Configuration

Example stdio configuration for an MCP client (e.g. Claude Desktop, VS Code):

```json
{
  "mcpServers": {
    "switcher": {
      "command": "pipenv",
      "args": ["run", "python", "-m", "switcher_mcp_server.server"],
      "cwd": "/path/to/switcher-mcp-server",
      "env": {
        "SWITCHER_API_URL": "https://switcherapi.com/api"
      }
    }
  }
}
```

* * *
#### Available Tools

| Tool                    | Description                                                                 |
|-------------------------|-----------------------------------------------------------------------------|
| `list_domains`          | List the domains the authenticated user owns and/or collaborates on.        |
| `list_environments`     | List environment names for a given domain id.                               |
| `list_groups`           | List the groups (id, name, description, activated) of a given domain id.    |
| `get_feature_flag`      | Get a feature flag's settings (domain, group, config, strategies, `hierarchy_activated`) by key, domain name, and optional environment (default: `default`). |
| `get_group_flags`       | List all feature flags of a group (each with `hierarchy_activated`) by group name, domain name, and optional environment (default: `default`). |
| `evaluate_feature_flag` | Evaluate whether a flag resolves to true/false for given strategy `inputs` (e.g. `{"VALUE_VALIDATION": "user1"}`) using the Switcher Client SDK resolver. Best-effort: relay is not evaluated. |
| `create_switcher`       | Create a feature flag in a group (by domain name, group name, `key`, `component`, optional `config_description`) and attach an existing component. Keys are normalized and unique per domain; a missing group is created only with `create_group=true`. All validations run before any write. Requires the `config:write` scope. |

* * *
#### Available Prompts

Prompts are user-selectable, guided templates (e.g. shown as `/switcher_domains` in MCP clients) that drive one of the tools above and ask the model to summarize or analyze its result. All prompts are prefixed with `switcher_` for easy discovery.

| Prompt                      | Drives                  | Description                                   |
|-----------------------------|-------------------------|-----------------------------------------------|
| `switcher_domains`          | `list_domains`          | Discover and summarize the Switcher domains accessible to the authenticated user. |
| `switcher_environments`     | `list_environments`     | List a Switcher domain's environments. |
| `switcher_groups`           | `list_groups`           | List a Switcher domain's groups. |
| `switcher_get_feature`      | `get_feature_flag`      | Fetch a Switcher feature flag's settings. |
| `switcher_get_group_flags`  | `get_group_flags`       | List all feature flags of a Switcher group. |
| `switcher_evaluate_feature` | `evaluate_feature_flag` | Evaluate whether a Switcher feature flag resolves to true or false for given inputs (JSON object string). |
| `switcher_create_feature`   | `create_switcher`       | Create a Switcher feature flag in a group and attach a component to it. |

* * *

*Did you find an error? Please, open an issue*
<a href="https://github.com/switcherapi/switcher-management/issues/new?title=fix:+[mcpserver.md]+-+[INSERT+SHORT+DESCRIPTION]" target="_blank">
    <img src="[$ASSETS_LOCATION]github.svg" style="width: 30px;">
</a>