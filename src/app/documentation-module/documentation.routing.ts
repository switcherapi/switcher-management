import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { DocumentationComponent } from './documentation/documentation.component';
import { SetupComponent } from './docs/setup.component';
import { EnvironmentComponent } from './docs/environment.component';
import { HomeComponent } from './docs/home.component';
import { ComponentsComponent } from './docs/components.component';
import { TeamComponent } from './docs/team.component';
import { MetricsComponent } from './docs/metrics.component';
import { StrategiesComponent } from './docs/strategies.component';
import { LibJavaComponent } from './docs/lib-java.component';
import { LibJavaScriptComponent } from './docs/lib-javascript.component';
import { LibPythonComponent } from './docs/lib-python.component';
import { LibGoComponent } from './docs/lib-go.component';
import { ApiComponent } from './docs/api.component';
import { ShortcutsComponent } from './docs/shortcuts.component';
import { RelayComponent } from './docs/relay.component';
import { SlackInstallationDocsComponent } from './docs/slack-installation.component';
import { SlackFeaturesDocsComponent } from './docs/slack-features.component';
import { GitOpsDocsComponent } from './docs/gitops.component';
import { McpServerComponent } from './docs/mcp-server.component';

const routes: Routes = [

  { path: '', component: DocumentationComponent,
    children: [
      { path: '', component: HomeComponent },
      { path: 'setup', component: SetupComponent },
      { path: 'environment', component: EnvironmentComponent },
      { path: 'components', component: ComponentsComponent },
      { path: 'team', component: TeamComponent },
      { path: 'metrics', component: MetricsComponent },
      { path: 'strategies', component: StrategiesComponent },
      { path: 'libjava', component: LibJavaComponent },
      { path: 'libjavascript', component: LibJavaScriptComponent },
      { path: 'libpython', component: LibPythonComponent },
      { path: 'libgo', component: LibGoComponent },
      { path: 'api', component: ApiComponent },
      { path: 'shortcuts', component: ShortcutsComponent },
      { path: 'relay', component: RelayComponent },
      { path: 'gitops', component: GitOpsDocsComponent },
      { path: 'mcpserver', component: McpServerComponent },
      { path: 'slackinstallation', component: SlackInstallationDocsComponent },
      { path: 'slackfeatures', component: SlackFeaturesDocsComponent }
    ]  
  }
  
];

@NgModule({
  imports: [
    RouterModule.forChild(routes)
  ],
  exports: [
    RouterModule
  ]
})
export class DocumentationRoutingModule {}
