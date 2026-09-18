export const projectStore = {
  projects: [],
  selectedProject: null,
  setProjects(projects) {
    this.projects = projects
  },
  select(project) {
    this.selectedProject = project
  },
}
