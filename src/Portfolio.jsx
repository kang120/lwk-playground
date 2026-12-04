import React, { useEffect, useRef } from 'react';
import profilePhoto from './portfolio-profile.jpg';
import './portfolio.css';

const linkedin = 'https://www.linkedin.com/in/weikang120/';
const projects = [
  {
    title: 'Multimodal AI agent',
    description: 'Built an internal AI agent that handles image recognition, natural language, and video understanding. Used AWS Lambda to connect the agent with other microservices.',
    stack: ['Gemini 1.5 Pro', 'GPT-4o', 'AWS Lambda'],
    diagram: ['Image', 'Language', 'Video'],
    center: 'AI agent',
  },
  {
    title: 'Cloud SaaS migration',
    description: 'Helped move web applications to a SaaS model to improve scalability and accessibility. Implemented single sign-on to simplify access and strengthen authentication.',
    stack: ['.NET Core', 'PostgreSQL', 'AWS'],
    diagram: ['Web app', 'Single sign-on', 'Database'],
    center: 'Cloud SaaS',
  },
];

const experience = [
  {
    company: 'EF Software Pte Ltd', country: 'Singapore', dates: 'Oct 2023 – Present',
    role: 'Software Engineer',
    work: [
      'Proposed and led a team initiative to integrate generative AI into company applications.',
      'Built web applications for day-to-day facilities management and maintained CI/CD pipelines for cloud releases.',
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
  ['Frontend', 'React · Angular · TypeScript · JavaScript · Tailwind CSS · Sass'],
  ['Backend', '.NET Core · Node.js · Spring Boot · MySQL · PostgreSQL'],
  ['Cloud & delivery', 'AWS · Docker · Terraform · Git · Ubuntu · CI/CD'],
  ['Generative AI', 'GPT-4o · Gemini 1.5 Pro · DeepSeek R1'],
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
          <p className="portfolio-lede">I build web applications for facilities management and integrate generative AI into the tools teams use every day.</p>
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
              <ul className="portfolio-stack" aria-label="Technologies">{project.stack.map(tool => <li key={tool}>{tool}</li>)}</ul>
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
