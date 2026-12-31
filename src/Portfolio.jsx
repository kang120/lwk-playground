import React, { useEffect, useRef } from 'react';
import profilePhoto from './portfolio-profile.jpg';
import './portfolio.css';

const linkedin = 'https://www.linkedin.com/in/weikang120/';
const projects = [
  {
    title: 'Personal Website',
    description: <>This site brings together my portfolio, <a href="#trip">travel routes</a>, and an <a href="#exchange">SGD-to-MYR converter</a>.</>,
    diagram: ['Portfolio', 'Travel routes', 'Exchange rates'],
    center: 'Website',
  },
  {
    title: 'WK Codex',
    description: 'A Windows desktop app for running Codex sessions. Submit prompts, follow progress, and review responses and file changes in one window. An animated office shows when Codex is researching, coding, or testing.',
    diagram: ['Prompts', 'Session activity', 'File changes'],
    center: 'Desktop app',
  },
];

const experience = [
  {
    company: 'Certis Technology (Singapore) Pte Ltd', country: 'Singapore', dates: 'Jun 2025 – Present',
    role: 'Software Engineer',
    work: [
      'Manage software and business development across Australia, Hong Kong, Thailand, and other markets.',
      'Gather requirements, map operational workflows, and turn stakeholder needs into technical specifications, user stories, and acceptance criteria.',
      'Deliver software through production deployment, manage AWS and Azure infrastructure, and maintain Git and CI/CD workflows.',
      'Deploy applications to Azure Kubernetes Service (AKS) and Amazon Elastic Kubernetes Service (EKS).',
    ],
  },
  {
    company: 'EF Software Pte Ltd', country: 'Singapore', dates: 'Oct 2023 – Jun 2025',
    role: 'Software Engineer',
    work: [
      'Proposed and led a team initiative to integrate generative AI into company applications.',
      'Built high-performance web applications for day-to-day facilities management and maintained version control and CI/CD pipelines for cloud releases.',
      'Helped migrate web applications to a SaaS model to improve scalability and accessibility.',
    ],
  },
  {
    company: 'Ounch Sdn Bhd', country: 'Malaysia', dates: 'May 2022 – May 2023',
    role: 'Software Engineer Intern & Part-time',
    work: [
      'Developed machine learning models for user behavior analysis and built interactive dashboards to visualize the results.',
      'Built functional prototypes, improved existing software and plugins, and provided technical support.',
    ],
  },
];

const skills = [
  ['Development', '.NET Core · React · MySQL · PostgreSQL · SQL Server · Git'],
  ['Deployment', 'Docker · Kubernetes · Helm · Argo CD'],
  ['Infrastructure', 'AWS · Azure · Terraform'],
  ['AI tools', 'Codex'],
];

export default function Portfolio() {
  const workHeading = useRef(null);
  useEffect(() => { document.title = 'Lee Wei Kang | Software Engineer'; }, []);

  return <main className="portfolio">
    <div className="portfolio-shell">
      <section className="portfolio-hero" aria-labelledby="portfolio-name">
        <div className="portfolio-intro">
          <p className="portfolio-role">Software Engineer</p>
          <h1 id="portfolio-name">Lee <span>Wei Kang</span></h1>
          <p className="portfolio-lede">I have four years of experience building high-performance web applications. My work spans requirements, development, CI/CD, and cloud infrastructure managed as code.</p>
          <div className="portfolio-actions">
            <button className="portfolio-primary" type="button" onClick={() => workHeading.current.focus()}>Explore projects</button>
            <a className="portfolio-link" href={linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
          </div>
        </div>
        <div className="portfolio-portrait"><img src={profilePhoto} alt="Lee Wei Kang" width="562" height="1000"/></div>
      </section>

      <section className="portfolio-section" aria-labelledby="portfolio-work">
        <h2 id="portfolio-work" ref={workHeading} tabIndex={-1}>Selected projects</h2>
        <div className="portfolio-projects">
          {projects.map(project => <article className="portfolio-project" key={project.title}>
            <div className="portfolio-diagram" aria-hidden="true">
              <div className="portfolio-diagram-inputs">{project.diagram.map(item => <span key={item}>{item}</span>)}</div>
              <div className="portfolio-diagram-core">{project.center}</div>
            </div>
            <div className="portfolio-project-copy">
              <h3>{project.title}</h3>
              <p>{project.description}</p>
            </div>
          </article>)}
        </div>
      </section>

      <section className="portfolio-section" aria-labelledby="portfolio-experience">
        <h2 id="portfolio-experience">Experience</h2>
        <div className="portfolio-timeline">
          {experience.map(job => <article key={job.company} className="portfolio-job">
            <div><h3>{job.company}</h3><p>{job.country}</p><p>{job.dates}</p></div>
            <div><h4>{job.role}</h4><ul>{job.work.map(item => <li key={item}>{item}</li>)}</ul></div>
          </article>)}
        </div>
      </section>

      <div className="portfolio-details">
        <section className="portfolio-section" aria-labelledby="portfolio-skills">
          <h2 id="portfolio-skills">Technical skills</h2>
          <dl>{skills.map(([label, tools]) => <div key={label}><dt>{label}</dt><dd>{tools}</dd></div>)}</dl>
        </section>
        <section className="portfolio-section portfolio-education" aria-labelledby="portfolio-education">
          <h2 id="portfolio-education">Education</h2>
          <p className="portfolio-grade">3.89 <span>CGPA</span></p>
          <h3>Bachelor’s in Computer Science (Hons), Artificial Intelligence</h3>
          <p>Multimedia University, Malaysia · 2019–2023</p>
        </section>
      </div>
      <footer className="portfolio-footer"><span>Lee Wei Kang</span><a href={linkedin} target="_blank" rel="noreferrer">Connect on LinkedIn</a></footer>
    </div>
  </main>;
}
