export type AuthConfig =
  | { type: 'none' }
  | { type: 'bearer'; token_secret_ref: string }
  | { type: 'basic'; username: string; password_secret_ref: string }
  | { type: 'api_key'; placement: 'header' | 'query'; name: string; value_secret_ref: string }
  | { type: 'oauth2_client_credentials';
      token_url: string; client_id: string; client_secret_secret_ref: string;
      scope?: string; audience?: string;
      extra_params?: Record<string, string>;
      send_as: 'basic_header' | 'body_form'; }
  | { type: 'oauth2_password';
      token_url: string; client_id: string; client_secret_secret_ref?: string;
      username: string; password_secret_ref: string; scope?: string; }
  | { type: 'custom_header'; header_name: string; value_template: string };
