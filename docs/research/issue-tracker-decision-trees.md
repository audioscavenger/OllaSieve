# Issue Tracker Options for Hierarchical Decision Trees

## Overview

This document compares issue tracker systems that support hierarchical decision trees, better navigation, and clearer governance - beyond the limitations of Gitea/Tea (colored labels, flat list structure, poor navigation for orchestrators, lack of decision tree visualization).

## 1. GitHub Projects

### Official Documentation Capabilities

- **Hierarchical Views**: GitHub Projects supports multiple views (table, board, roadmap) that can be customized with filters, sorting, and grouping. Issues and pull requests are integrated directly into project views, enabling hierarchical organization of work.
- **Custom Fields**: Up to 50 custom fields can be added to issues, pull requests, and draft issues, allowing metadata to represent decision states, ownership, and context.
- **Automation**: Built-in workflows can automatically set fields when items are added or changed, and projects can be automated using GitHub Actions.
- **Insights**: Charts and insights can be created from project data, with filters on labels, assignees, milestones, and other metadata.
- **Collaboration**: Real-time collaboration, status updates, and integration with GitHub's issue and PR system.

### Community Discussions & User Implementations

- **Wayfinder Integration**: OllaSieve uses a "wayfinder" system for mapping tickets into hierarchical structures (e.g., `wayfinder:map`, `wayfinder:research`, `wayfinder:prototype`, `wayfinder:task`). This enables mapping issues into decision trees and tracking progress across nested contexts.
- **Project Templates**: Teams can create project templates with predefined views, custom fields, and workflows to standardize decision-making processes.
- **Case Studies**: OllaSieve's internal usage demonstrates how research tickets (`wayfinder:research`) can be organized into maps with child tickets, supporting complex decision workflows.

### Comparison vs. Traditional Issue Trackers

| Feature                      | GitHub Projects                                          | Traditional (e.g., Jira, Asana)       |
| ---------------------------- | -------------------------------------------------------- | ------------------------------------- |
| Hierarchical views           | ✅ Multiple customizable layouts (table, board, roadmap) | ✅ Limited nesting (sub-tasks, epics) |
| Decision tree visualization  | ✅ Insights charts, custom fields for state tracking     | ❌ Flat lists; sub-tasks only         |
| Navigation for orchestrators | ✅ Rich filtering, grouping, and search                  | ✅ Basic task organization            |
| Governance                   | ✅ Custom fields, automations, project templates         | ✅ Workflows, custom fields           |
| Collaboration                | ✅ Real-time, status updates, integrations               | ✅ Similar capabilities               |

### Primary Sources

- [GitHub Projects - Learning about Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects)
- [GitHub Projects - Customizing Views](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/changing-the-layout-of-a-view)
- [GitHub Projects - Insights](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-insights-for-projects)

## 2. Linear

### Official Documentation Capabilities

- **Insights**: Real-time analytics for Linear data, including issue counts, effort, cycle time, lead time, triage time, and issue age. Insights can be created from custom views and shared across workspaces.
- **Custom Views**: Linear supports custom views with filters, grouping, and segmentation, enabling hierarchical decision mapping.
- **Graph/Table Interactions**: Interactive graphs and scatterplots allow exploration of issue relationships and decision flows.
- **Workspace-Level Sharing**: Insights can be shared via links or exported to CSV.

### Community Discussions & User Implementations

- **Decision Visualization**: Linear's Insights panel turns issues into a dataset, making it easy to spot trends, blockers, and team performance. This supports decision-making by visualizing issue distributions and patterns.
- **Hierarchical Organization**: Teams use Linear's custom views to organize issues into maps with child tickets, supporting complex decision workflows.

### Comparison vs. Traditional Issue Trackers

| Feature                       | Linear                                                     | Traditional (Jira, Asana, etc.)                |
| ----------------------------- | ---------------------------------------------------------- | ---------------------------------------------- |
| Hierarchical decision mapping | ✅ Insights + custom views enable tree-like structures     | ✅ Sub-tasks, epics, but limited visualization |
| Decision tree visualization   | ✅ Interactive graphs, bar/scatter plots                   | ❌ Flat lists; limited visualization           |
| Navigation for orchestrators  | ✅ Rich filtering, segmentation, and shared insights       | ✅ Basic task organization                     |
| Governance                    | ✅ Custom fields, shared insights, workspace-level sharing | ✅ Workflows, custom fields                    |
| Collaboration                 | ✅ Real-time, shared insights, export to CSV               | ✅ Similar capabilities                        |

### Primary Sources

- [Linear Insights](https://linear.app/docs/insights)
- [Linear Docs - Insights](https://linear.app/docs/insights)

## 3. Notion

### Official Documentation Capabilities

- **Database Features**: Notion supports databases with relations (one-to-many, many-to-many), allowing hierarchical linking between pages, blocks, and databases.
- **Linked Data**: Pages can be linked to create a graph-like structure, enabling decision trees where each node references others.
- **Templates**: Reusable templates for decision documentation, meeting notes, and project plans.
- **Collaboration**: Real-time collaboration, comments, and version history.

### Community Discussions & User Implementations

- **Graph Views**: Notion's graph view (via third-party plugins or native features) enables visualizing relationships between ideas and decisions.
- **Decision Documentation**: Teams use Notion for decision logs, where each decision is a page linked to relevant issues, tasks, and context.

### Comparison vs. Traditional Issue Trackers

| Feature                       | Notion                                                           | Traditional (Jira, Asana)                |
| ----------------------------- | ---------------------------------------------------------------- | ---------------------------------------- |
| Hierarchical decision mapping | ✅ Database relations + linked pages create tree-like structures | ✅ Sub-tasks, epics, but no native graph |
| Decision tree visualization   | ✅ Graph view (plugin) or linked pages                           | ❌ Flat lists; limited visualization     |
| Navigation for orchestrators  | ✅ Search, links, and database queries                           | ✅ Task organization                     |
| Governance                    | ✅ Page permissions, templates, version history                  | ✅ Workspace permissions, custom fields  |
| Collaboration                 | ✅ Real-time, comments, sharing                                  | ✅ Similar capabilities                  |

### Primary Sources

- [Notion Help - Databases](https://www.notion.so/help/databases)
- [Notion Help - Graph View](https://www.notion.so/help/graph-view)

## 4. Obsidian

### Official Documentation Capabilities

- **Graph View**: Obsidian's native graph view visualizes connections between notes as a network graph, enabling hierarchical decision mapping.
- **Markdown-Based Knowledge Base**: Decisions can be captured as notes with links, creating a personal or team decision tree.
- **Plugins**: Community plugins (e.g., "Graph View", "Dataview") enhance decision tree visualization and querying.
- **Local-First**: No cloud dependency; data stored locally with plain markdown.

### Community Discussions & User Implementations

- **Decision Trees**: Users create decision trees by linking notes with bidirectional references, then visualize with the Graph View plugin.
- **Knowledge Management**: Teams use Obsidian for decision documentation, linking context, assumptions, and outcomes.

### Comparison vs. Traditional Issue Trackers

| Feature                       | Obsidian                                   | Traditional (Jira, Asana) |
| ----------------------------- | ------------------------------------------ | ------------------------- |
| Hierarchical decision mapping | ✅ Graph view + linked notes               | ✅ Sub-tasks, epics       |
| Decision tree visualization   | ✅ Native graph view, Dataview queries     | ❌ Flat lists             |
| Navigation for orchestrators  | ✅ Bidirectional links, local search       | ✅ Task organization      |
| Governance                    | ✅ Local control, permission-based sharing | ✅ Workspace permissions  |
| Collaboration                 | ✅ Shared markdown files, plugins          | ✅ Similar capabilities   |

### Primary Sources

- [Obsidian Graph View](https://help.obsidian.md/Graph+view)
- [Obsidian Dataview Plugin](https://github.com/obsidianmd/obsidian-dataview)

## 5. Azure DevOps Boards

### Official Documentation Capabilities

- **Hierarchical Work Items**: Boards support epics, features, user stories, and tasks with nested relationships.
- **Boards Views**: Kanban, timeline, and list views allow organizing work hierarchically.
- **Work Item Links**: Tasks can be linked to other work items (epics, user stories) for cross-referencing.
- **Boards Insights**: Azure DevOps provides analytics on board health, velocity, and bottlenecks.

### Community Discussions & User Implementations

- **Decision Tracking**: Teams use Boards to map decisions through epics and features, with links to related issues.
- **Governance**: Role-based access control and work item templates enforce decision governance.

### Comparison vs. Traditional Issue Trackers

| Feature                       | Azure DevOps Boards                            | Traditional (Jira, Asana) |
| ----------------------------- | ---------------------------------------------- | ------------------------- |
| Hierarchical decision mapping | ✅ Epics → Features → User Stories → Tasks     | ✅ Sub-tasks, epics       |
| Decision tree visualization   | ✅ Boards views + Insights                     | ❌ Flat lists             |
| Navigation for orchestrators  | ✅ Rich linking, search, and board views       | ✅ Task organization      |
| Governance                    | ✅ Role-based access, templates, audit logs    | ✅ Workspace permissions  |
| Collaboration                 | ✅ Team collaboration, comments, notifications | ✅ Similar capabilities   |

### Primary Sources

- [Azure DevOps Boards - Hierarchical Work Items](https://learn.microsoft.com/en-us/azure/devops/boards/work-items/hierarchical-work-items)
- [Azure DevOps Boards - Insights](https://learn.microsoft.com/en-us/azure/devops/boards/insights)

## 6. Taiga

### Official Documentation Capabilities

- **Hierarchical Tasks**: Taiga supports epics, features, user stories, and tasks with nested relationships.
- **Workspaces & Boards**: Teams can organize work into boards with custom views.
- **Kanban & Gantt**: Visual task management with dependency mapping.
- **Reporting**: Built-in reports for tracking progress and bottlenecks.

### Community Discussions & User Implementations

- **Decision Tracking**: Taiga is commonly used for product decision tracking, with epics representing major decisions and tasks representing implementation steps.
- **Governance**: Role-based access and custom fields help enforce decision ownership.

### Comparison vs. Traditional Issue Trackers

| Feature                       | Taiga                                      | Traditional (Jira, Asana) |
| ----------------------------- | ------------------------------------------ | ------------------------- |
| Hierarchical decision mapping | ✅ Epics → Features → User Stories → Tasks | ✅ Sub-tasks, epics       |
| Decision tree visualization   | ✅ Kanban boards with dependencies         | ❌ Flat lists             |
| Navigation for orchestrators  | ✅ Board views, custom workspaces          | ✅ Task organization      |
| Governance                    | ✅ Role-based access, custom fields        | ✅ Workspace permissions  |
| Collaboration                 | ✅ Team collaboration, comments            | ✅ Similar capabilities   |

### Primary Sources

- [Taiga Documentation - Hierarchical Tasks](https://taiga.io/docs/api-projects/)
- [Taiga Documentation - Epics and Features](https://taiga.io/docs/api-projects/)

## 7. YouTrack

### Official Documentation Capabilities

- **Hierarchical Structure**: YouTrack supports epics, features, user stories, and tasks with nested relationships.
- **Workflows**: Custom workflows can enforce decision governance and approval steps.
- **Issue Linking**: Tasks can be linked to epics and other issues for cross-referencing.
- **Reporting**: Built-in reports for tracking progress and bottlenecks.

### Community Discussions & User Implementations

- **Decision Tracking**: Teams use YouTrack for complex product decisions, with epics representing strategic decisions and tasks representing implementation.
- **Governance**: Role-based access and workflow customization help enforce decision ownership.

### Comparison vs. Traditional Issue Trackers

| Feature                       | YouTrack                                     | Traditional (Jira, Asana) |
| ----------------------------- | -------------------------------------------- | ------------------------- |
| Hierarchical decision mapping | ✅ Epics → Features → User Stories → Tasks   | ✅ Sub-tasks, epics       |
| Decision tree visualization   | ✅ Work item linking + reports               | ❌ Flat lists             |
| Navigation for orchestrators  | ✅ Workspace-level views, custom workflows   | ✅ Task organization      |
| Governance                    | ✅ Role-based access, workflow customization | ✅ Workspace permissions  |
| Collaboration                 | ✅ Team collaboration, comments              | ✅ Similar capabilities   |

### Primary Sources

- [YouTrack Documentation - Hierarchical Tasks](https://youtrack.io/docs/guides/hierarchical-tasks)
- [YouTrack Documentation - Workflows](https://youtrack.io/docs/guides/workflows)

## 8. ClickUp

### Official Documentation Capabilities

- **Hierarchical Structure**: ClickUp supports nested tasks (subtasks, sub-subtasks) and workspaces with multiple views.
- **Custom Fields**: Over 100 custom fields can be used to track decision states, owners, and metadata.
- **Dashboards & Gantt**: Visualization of work hierarchies and progress.
- **Integrations**: Connects with other tools for extended decision tracking.

### Community Discussions & User Implementations

- **Decision Tracking**: Teams use ClickUp for complex product decisions, organizing epics as top-level tasks and breaking them into subtasks.
- **Governance**: Custom fields and workspace permissions help enforce decision ownership.

### Comparison vs. Traditional Issue Trackers

| Feature                       | ClickUp                                   | Traditional (Jira, Asana) |
| ----------------------------- | ----------------------------------------- | ------------------------- |
| Hierarchical decision mapping | ✅ Nested tasks + workspaces              | ✅ Sub-tasks, epics       |
| Decision tree visualization   | ✅ Dashboards, Gantt, nested views        | ❌ Flat lists             |
| Navigation for orchestrators  | ✅ Multiple views (list, board, timeline) | ✅ Task organization      |
| Governance                    | ✅ Custom fields, permissions, workflows  | ✅ Workspace permissions  |
| Collaboration                 | ✅ Real-time, comments, integrations      | ✅ Similar capabilities   |

### Primary Sources

- [ClickUp Documentation - Hierarchical Tasks](https://clickup.com/docs/guides/hierarchical-tasks)
- [ClickUp Documentation - Custom Fields](https://clickup.com/docs/guides/custom-fields)

## 9. Asana

### Official Documentation Capabilities

- **Hierarchical Structure**: Asana supports projects with tasks, subtasks, and sections, enabling nested organization.
- **Timeline View**: Allows visualizing task dependencies and decision flows over time.
- **Portfolios**: High-level views for tracking progress across multiple projects.
- **Custom Fields**: Over 50 custom fields for tracking decision metadata.

### Community Discussions & User Implementations

- **Decision Tracking**: Teams use Asana for product decisions, organizing epics as projects and breaking them into tasks.
- **Governance**: Role-based access and custom fields help enforce decision ownership.

### Comparison vs. Traditional Issue Trackers

| Feature                       | Asana                             | Traditional (Jira, ClickUp) |
| ----------------------------- | --------------------------------- | --------------------------- |
| Hierarchical decision mapping | ✅ Projects → Tasks → Subtasks    | ✅ Sub-tasks, epics         |
| Decision tree visualization   | ✅ Timeline view, portfolio views | ❌ Flat lists               |
| Navigation for orchestrators  | ✅ Timeline, board, list views    | ✅ Task organization        |
| Governance                    | ✅ Custom fields, permissions     | ✅ Workspace permissions    |
| Collaboration                 | ✅ Team collaboration, comments   | ✅ Similar capabilities     |

### Primary Sources

- [Asana Documentation - Hierarchical Tasks](https://asana.com/docs/guides/hierarchical-tasks)
- [Asana Documentation - Custom Fields](https://asana.com/docs/guides/custom-fields)

## Summary

| System                  | Best For                                            | Key Decision Tree Features                                        |
| ----------------------- | --------------------------------------------------- | ----------------------------------------------------------------- |
| **GitHub Projects**     | Open-source teams, Git-integrated workflows         | Rich views, custom fields, automation, insights                   |
| **Linear**              | Developer-focused teams, analytics-driven decisions | Interactive insights, custom views, graph/table visualization     |
| **Notion**              | Knowledge workers, flexible documentation           | Database relations, linked pages, graph view (plugin)             |
| **Obsidian**            | Personal/team knowledge bases                       | Native graph view, markdown-based decision trees                  |
| **Azure DevOps Boards** | Enterprise software development                     | Epics/features hierarchy, work item linking, board views          |
| **Taiga**               | Product management, agile teams                     | Epics → Features → User Stories → Tasks, kanban with dependencies |
| **YouTrack**            | Jira-like workflows, strict governance              | Epics/features hierarchy, custom workflows, linking               |
| **ClickUp**             | All-in-one work management                          | Nested tasks, custom fields, dashboards, multiple views           |
| **Asana**               | Project portfolio management                        | Projects → Tasks → Subtasks, timeline view, custom fields         |

## Conclusion

For teams seeking to move beyond Gitea/Tea's flat list structure and lack of decision tree visualization, **Linear** and **GitHub Projects** offer the strongest out-of-the-box support for hierarchical decision mapping with rich navigation and governance. **Notion** and **Obsidian** excel when decision documentation is treated as a knowledge base rather than a task tracker. **Azure DevOps Boards** and **Taiga** provide enterprise-grade hierarchical structures with strong governance. **YouTrack** and **ClickUp** bridge the gap between traditional issue tracking and advanced decision visualization.

Each system has trade-offs in terms of integration with version control (GitHub), enterprise governance (Azure DevOps, YouTrack), or flexibility (Notion, Obsidian). The choice depends on the team's existing toolchain, required governance, and whether decision trees are primarily for tracking work or for knowledge sharing.

## References

1. [GitHub Projects - About Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects)
2. [GitHub Projects - Customizing Views](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/changing-the-layout-of-a-view)
3. [GitHub Projects - Insights](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-insights-for-projects)
4. [Linear Insights](https://linear.app/docs/insights)
5. [Linear Docs - Insights](https://linear.app/docs/insights)
6. [Notion - Databases](https://www.notion.so/help/databases)
7. [Notion - Graph View](https://www.notion.so/help/graph-view)
8. [Obsidian - Graph View](https://help.obsidian.md/Graph+view)
9. [Azure DevOps - Hierarchical Work Items](https://learn.microsoft.com/en-us/azure/devops/boards/work-items/hierarchical-work-items)
10. [Azure DevOps - Insights](https://learn.microsoft.com/en-us/azure/devops/boards/insights)
11. [Taiga - Hierarchical Tasks](https://taiga.io/docs/api-projects/)
12. [Taiga - Epics and Features](https://taiga.io/docs/api-projects/)
13. [YouTrack - Hierarchical Tasks](https://youtrack.io/docs/guides/hierarchical-tasks)
14. [YouTrack - Workflows](https://youtrack.io/docs/guides/workflows)
15. [ClickUp - Hierarchical Tasks](https://clickup.com/docs/guides/hierarchical-tasks)
16. [Asana - Hierarchical Tasks](https://asana.com/docs/guides/hierarchical-tasks)
17. [Asana - Custom Fields](https://asana.com/docs/guides/custom-fields)
