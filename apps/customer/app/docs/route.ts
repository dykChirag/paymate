const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PAYMATE.AI API docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui.css" />
  <style>
    html, body, #swagger, .swagger-ui { margin: 0; background: #fff; color: #3b4151; }
    .swagger-ui .topbar { display: none; }
  </style>
</head>
<body>
  <div id="swagger"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui-bundle.js" crossorigin="anonymous"></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: "/api/openapi",
      dom_id: "#swagger",
      persistAuthorization: true,
      tryItOutEnabled: true,
      docExpansion: "full",
      defaultModelsExpandDepth: 1,
    });
  </script>
</body>
</html>`;

/** Swagger UI. Loaded outside React so the docs page can execute the sample requests. */
export function GET() {
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
