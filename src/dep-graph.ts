import { readFile, writeFile } from "fs/promises";

interface Tool {
  slug: string;
  name: string;
  description: string;
  inputParameters?: {
    properties?: Record<string, { description?: string; type?: string }>;
    required?: string[];
  };
}

const PARAM_PROVIDERS: Record<string, string[]> = {
  calendarId: ["GOOGLESUPER_CALENDAR_LIST"],
  calendar_id: ["GOOGLESUPER_CALENDAR_LIST"],
  fileId: ["GOOGLESUPER_DRIVE_FILE_LIST"],
  file_id: ["GOOGLESUPER_DRIVE_FILE_LIST"],
  spreadsheetId: ["GOOGLESUPER_DRIVE_FILE_LIST"],
  spreadsheet_id: ["GOOGLESUPER_DRIVE_FILE_LIST"],
  document_id: ["GOOGLESUPER_DRIVE_FILE_LIST"],
  message_id: ["GOOGLESUPER_GMAIL_LIST_MESSAGES"],
  messageIds: ["GOOGLESUPER_GMAIL_LIST_MESSAGES"],
  rule_id: ["GOOGLESUPER_ACL_LIST"],
  albumId: ["GOOGLESUPER_PHOTOS_LIST_ALBUMS"],
  mediaItemIds: ["GOOGLESUPER_PHOTOS_LIST_MEDIA_ITEMS"],
  sheet_id: ["GOOGLESUPER_SHEETS_GET_SPREADSHEET"],
  sheet_name: ["GOOGLESUPER_SHEETS_GET_SPREADSHEET"],
  resourceId: ["GOOGLESUPER_DRIVE_FILE_LIST"],
  tasklist_id: ["GOOGLESUPER_TASKS_LIST_TASKLISTS"],
  tasklist: ["GOOGLESUPER_TASKS_LIST_TASKLISTS"],
  repo: ["GITHUB_LIST_REPOSITORIES_FOR_AUTHENTICATED_USER"],
  owner: ["GITHUB_LIST_ORGANIZATIONS_FOR_THE_AUTHENTICATED_USER"],
  issue_number: ["GITHUB_LIST_REPOSITORY_ISSUES"],
  issue_id: ["GITHUB_LIST_REPOSITORY_ISSUES"],
  pull_number: ["GITHUB_LIST_PULL_REQUESTS"],
  gist_id: ["GITHUB_LIST_GISTS_FOR_THE_AUTHENTICATED_USER"],
  invitation_id: ["GITHUB_LIST_REPOSITORY_INVITATIONS"],
  installation_id: ["GITHUB_LIST_APP_INSTALLATIONS_FOR_THE_AUTHENTICATED_USER"],
  run_id: ["GITHUB_LIST_WORKFLOW_RUNS_FOR_A_REPOSITORY"],
  runner_id: ["GITHUB_LIST_SELF_HOSTED_RUNNERS_FOR_A_REPOSITORY"],
  project_id: ["GITHUB_LIST_PROJECTS_FOR_A_REPOSITORY"],
  project_number: ["GITHUB_LIST_PROJECTS_FOR_A_REPOSITORY"],
  team_slug: ["GITHUB_LIST_TEAMS"],
  org: ["GITHUB_LIST_ORGANIZATIONS_FOR_THE_AUTHENTICATED_USER"],
  username: ["GITHUB_GET_THE_AUTHENTICATED_USER"],
  secret_name: ["GITHUB_LIST_REPO_SECRETS"],
  repository_id: ["GITHUB_LIST_REPOSITORIES_FOR_AUTHENTICATED_USER"],
  branch: ["GITHUB_LIST_BRANCHES"],
  role_id: ["GITHUB_LIST_ROLES_FOR_AN_ORGANIZATION"],
};

async function main() {
  console.log("Loading tools...");
  const gsuperRaw = await readFile("googlesuper_tools.json", "utf-8");
  const githubRaw = await readFile("github_tools.json", "utf-8");

  const gsuper: Tool[] = JSON.parse(gsuperRaw).slice(0, 50);
  const github: Tool[] = JSON.parse(githubRaw).slice(0, 50);
  const allTools = [...gsuper, ...github];

  const deps: { fromTool: string; toTool: string; requiredParam: string; reason: string }[] = [];

  for (const tool of allTools) {
    const required = tool.inputParameters?.required || [];
    for (const param of required) {
      const providers = PARAM_PROVIDERS[param];
      if (providers) {
        for (const provider of providers) {
          deps.push({
            fromTool: provider,
            toTool: tool.slug,
            requiredParam: param,
            reason: `${param} must be fetched via ${provider} before calling ${tool.slug}`,
          });
        }
      }
    }
  }

  console.log(`Found ${deps.length} dependencies across ${allTools.length} tools`);

  const allNodeSlugs = new Set([...allTools.map(t => t.slug), ...deps.map(d => d.fromTool)]);
  const slugToName = new Map(allTools.map(t => [t.slug, t.name]));

  const nodes = [...allNodeSlugs].map(slug => ({
    id: slug,
    label: slug.replace(/^(GOOGLESUPER|GITHUB)_/, '').replace(/_/g, ' ').toLowerCase(),
    title: slugToName.get(slug) || slug,
    group: slug.startsWith('GOOGLESUPER') ? 'google' : 'github',
    size: deps.filter(d => d.fromTool === slug).length > 3 ? 20 : 10,
  }));

  const edges = deps.map((d, i) => ({
    id: i, from: d.fromTool, to: d.toTool,
    label: d.requiredParam, title: d.reason,
  }));

  const html = `<!DOCTYPE html>
<html>
<head>
  <title>Tool Dependency Graph</title>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/vis/4.21.0/vis.min.js"></script>
  <link href="https://cdnjs.cloudflare.com/ajax/libs/vis/4.21.0/vis.min.css" rel="stylesheet"/>
  <style>
    body { margin: 0; background: #0f172a; font-family: Arial; color: #f1f5f9; }
    #graph { width: 100vw; height: 100vh; }
    #info { position: absolute; top: 20px; left: 20px; background: #1e293b; padding: 16px 20px; border-radius: 10px; font-size: 13px; line-height: 1.9; border: 1px solid #334155; min-width: 200px; }
    #info h3 { margin: 0 0 10px; color: #60a5fa; font-size: 15px; }
    .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 6px; vertical-align: middle; }
    .stat { color: #94a3b8; } .stat b { color: #f1f5f9; }
  </style>
</head>
<body>
  <div id="info">
    <h3>Tool Dependency Graph</h3>
    <div class="stat">Tools: <b>${nodes.length}</b></div>
    <div class="stat">Dependencies: <b>${edges.length}</b></div>
    <div style="margin-top:12px;font-size:12px;color:#64748b">
      <div><span class="dot" style="background:#3b82f6"></span>Google Super</div>
      <div><span class="dot" style="background:#10b981"></span>GitHub</div>
    </div>
    <div style="margin-top:10px;font-size:11px;color:#475569">Arrows = must run first<br/>Hover for details · Scroll to zoom</div>
  </div>
  <div id="graph"></div>
  <script>
    const nodes = new vis.DataSet(${JSON.stringify(nodes)});
    const edges = new vis.DataSet(${JSON.stringify(edges)});
    const options = {
      nodes: { shape: 'dot', font: { color: '#94a3b8', size: 11 }, borderWidth: 2 },
      groups: {
        google: { color: { background: '#3b82f6', border: '#1d4ed8', highlight: { background: '#60a5fa' } } },
        github: { color: { background: '#10b981', border: '#059669', highlight: { background: '#34d399' } } }
      },
      edges: {
        arrows: { to: { enabled: true, scaleFactor: 0.7 } },
        color: { color: '#1e293b', highlight: '#60a5fa' },
        font: { color: '#475569', size: 9, strokeWidth: 0 },
        smooth: { type: 'curvedCW', roundness: 0.25 },
        width: 1.5
      },
      physics: { stabilization: { iterations: 400 }, barnesHut: { gravitationalConstant: -12000, springLength: 180 } },
      interaction: { hover: true, tooltipDelay: 80, navigationButtons: true }
    };
    new vis.Network(document.getElementById('graph'), { nodes, edges }, options);
  </script>
</body>
</html>`;

  await writeFile("dep-graph.html", html, "utf-8");
  await writeFile("dep-graph.json", JSON.stringify({ summary: { tools: allTools.length, dependencies: deps.length }, dependencies: deps }, null, 2), "utf-8");
  console.log("Done. Open dep-graph.html");
}

main();