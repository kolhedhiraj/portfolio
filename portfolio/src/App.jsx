import { useEffect, useState } from 'react'
import { ArrowIcon } from './icons'
import ServicePage from './ServicePage'
import { services } from './services'
import './App.css'

const processSteps = [
  {
    number: '01',
    title: 'Understand',
    description:
      'We start with your goals, audience and current challenges—not a one-size-fits-all template.',
  },
  {
    number: '02',
    title: 'Plan',
    description:
      'Together, we shape a practical roadmap, clear priorities and the right tools for the job.',
  },
  {
    number: '03',
    title: 'Create',
    description:
      'We design, build and refine your solution with regular communication along the way.',
  },
  {
    number: '04',
    title: 'Support',
    description:
      'After launch, we can help maintain, improve and measure your digital presence.',
  },
]

const technologies = [
  'React',
  'Next.js',
  'WordPress',
  'Angular',
  'Node.js',
  'Shopify',
  'Google Analytics',
  'Google Tag Manager',
]

const iconArtwork = {
  browser: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M3 9h18M7 6.5h.01M10 6.5h.01M8 13h8M8 16h5" />
    </>
  ),
  app: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="3" width="8" height="5" rx="2" />
      <rect x="13" y="10" width="8" height="11" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
    </>
  ),
  shop: (
    <>
      <path d="M4 9h16l-1.5 11h-13L4 9Z" />
      <path d="M8 9a4 4 0 0 1 8 0M9 13v.01M15 13v.01" />
    </>
  ),
  care: (
    <>
      <path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z" />
      <path d="m8.5 12 2.2 2.2 4.8-4.8" />
    </>
  ),
  maintenance: (
    <>
      <path d="M4 5h16M4 12h16M4 19h16" />
      <circle cx="8" cy="5" r="2" fill="currentColor" />
      <circle cx="15" cy="12" r="2" fill="currentColor" />
      <circle cx="10" cy="19" r="2" fill="currentColor" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19V5M4 19h17" />
      <path d="m7 15 4-4 3 2 6-7" />
      <path d="M16 6h4v4" />
    </>
  ),
  creative: (
    <>
      <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
      <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
      <path d="m5 3 .7 1.3L7 5l-1.3.7L5 7l-.7-1.3L3 5l1.3-.7L5 3Z" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
}

function Icon({ name, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {iconArtwork[name]}
    </svg>
  )
}

function getActiveServiceSlug() {
  const pathMatch = window.location.pathname.match(/\/services\/([^/]+)\/?$/)
  const hashMatch = window.location.hash.match(/^#\/services\/([^/?#]+)/)
  return pathMatch?.[1] ?? hashMatch?.[1] ?? null
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeServiceSlug, setActiveServiceSlug] = useState(getActiveServiceSlug)
  const logoUrl = `${import.meta.env.BASE_URL}shree-balaji-technologies-logo.png`
  const baseUrl = import.meta.env.BASE_URL
  const homeTitle = 'Website Development in Badlapur | Shree Balaji Technologies'
  const homeDescription =
    'Shree Balaji Technologies in Badlapur builds responsive websites, web apps and Shopify stores, with website maintenance, analytics setup, design and video services.'
  const email = 'kolhedhiraj76@gmail.com'
  const phone = '+917972074138'
  const whatsappUrl =
    'https://wa.me/917972074138?text=Hi%2C%20I%27d%20like%20to%20discuss%20a%20project.'
  const activeService = services.find((service) => service.slug === activeServiceSlug)

  const closeMenu = () => setMenuOpen(false)

  useEffect(() => {
    const syncServiceRoute = () => {
      const nextServiceSlug = getActiveServiceSlug()
      setActiveServiceSlug(nextServiceSlug)
      setMenuOpen(false)

      requestAnimationFrame(() => {
        if (nextServiceSlug) {
          window.scrollTo({ top: 0, behavior: 'smooth' })
          return
        }

        const targetId = window.location.hash.slice(1)
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' })
      })
    }

    window.addEventListener('hashchange', syncServiceRoute)
    return () => window.removeEventListener('hashchange', syncServiceRoute)
  }, [])

  useEffect(() => {
    const title = activeService?.seoTitle ?? homeTitle
    const description = activeService?.metaDescription ?? homeDescription
    const canonicalUrl = activeService
      ? `${window.location.origin}${baseUrl}services/${activeService.slug}/`
      : `${window.location.origin}${baseUrl}`

    document.title = title
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonicalUrl)
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', title)
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', description)
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonicalUrl)
  }, [activeService, baseUrl, homeDescription, homeTitle])

  return (
    <div className="site-shell" id="top">
      <header className="site-header">
        <div className="header-inner">
          <a className="brand-link" href={`${baseUrl}#top`} onClick={closeMenu}>
            <img
              className="brand-logo"
              src={logoUrl}
              alt="Shree Balaji Technologies — Innovate, Design, Transform"
            />
          </a>

          <button
            aria-controls="primary-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={`menu-toggle${menuOpen ? ' is-open' : ''}`}
            onClick={() => setMenuOpen((isOpen) => !isOpen)}
            type="button"
          >
            <span />
            <span />
          </button>

          <nav
            aria-label="Main navigation"
            className={`main-nav${menuOpen ? ' is-open' : ''}`}
            id="primary-navigation"
          >
            <a href={`${baseUrl}#services`} onClick={closeMenu}>Services</a>
            <a href={`${baseUrl}#approach`} onClick={closeMenu}>Our approach</a>
            <a href={`${baseUrl}#technology`} onClick={closeMenu}>Technology</a>
            <a className="nav-contact" href={`${baseUrl}#contact`} onClick={closeMenu}>
              Let&apos;s talk <ArrowIcon diagonal />
            </a>
          </nav>
        </div>
      </header>

      <main>
        {activeServiceSlug ? (
          activeService ? (
            <ServicePage service={activeService} />
          ) : (
            <section className="service-not-found content-width">
              <p className="eyebrow section-eyebrow">PAGE NOT FOUND</p>
              <h1>This service page isn&apos;t available.</h1>
              <a className="button button-primary" href={`${baseUrl}#services`}>
                Browse services <ArrowIcon />
              </a>
            </section>
          )
        ) : (
          <>
        <section aria-labelledby="hero-title" className="hero-section">
          <div className="hero-inner content-width">
            <div className="hero-copy">
              <p className="eyebrow">
                <span className="eyebrow-mark" />
                Innovate <span>·</span> Design <span>·</span> Transform
              </p>
              <h1 id="hero-title">
                Websites and apps,
                <br />
                <span>built for business.</span>
              </h1>
              <p className="hero-description">
                Shree Balaji Technologies in Badlapur builds mobile-friendly
                websites, custom web apps and Shopify stores, with maintenance,
                analytics and creative support.
              </p>
              <div className="hero-actions">
                <a className="button button-primary" href="#services">
                  Explore our services <ArrowIcon />
                </a>
                <a className="text-link" href="#contact">
                  Start a conversation <ArrowIcon diagonal />
                </a>
              </div>
              <div className="hero-note">
                <span className="note-line" />
                From first idea to ongoing support
              </div>
            </div>

            <div aria-label="A preview of a connected digital project" className="hero-visual" role="img">
              <div className="visual-orbit orbit-one" />
              <div className="visual-orbit orbit-two" />
              <div className="visual-spark spark-one">✳</div>
              <div className="visual-spark spark-two">✳</div>
              <div className="visual-caption">DESIGNED AROUND YOUR BUSINESS</div>

              <div className="project-card">
                <div className="project-card-top">
                  <div className="window-dots"><i /><i /><i /></div>
                  <span>PROJECT OVERVIEW</span>
                  <span className="card-menu">•••</span>
                </div>
                <div className="project-card-body">
                  <div className="project-heading">
                    <div>
                      <span className="card-kicker">YOUR NEXT CHAPTER</span>
                      <h2>Built to move<br />your business forward.</h2>
                    </div>
                    <div className="project-stamp"><span>SB</span></div>
                  </div>
                  <div className="project-progress">
                    <div className="progress-label">
                      <span>Ideas in motion</span>
                      <span>01 — 04</span>
                    </div>
                    <div className="progress-track"><span /></div>
                  </div>
                  <div className="project-flow">
                    <div><b>01</b><span>Discover</span></div>
                    <span className="flow-dash" />
                    <div className="flow-active"><b>02</b><span>Design</span></div>
                    <span className="flow-dash" />
                    <div><b>03</b><span>Develop</span></div>
                  </div>
                </div>
              </div>

              <div className="floating-chip chip-web">
                <span className="chip-icon"><Icon name="browser" /></span>
                <span><b>Web experiences</b><small>Made for people</small></span>
              </div>
              <div className="floating-chip chip-growth">
                <span className="growth-dot" />
                <span><b>Built for what&apos;s next</b><small>Thoughtful by design</small></span>
              </div>
              <div className="visual-footnote">IDEA <span>→</span> IMPACT</div>
            </div>
          </div>

          <div className="hero-bottom content-width">
            <span>Good technology should feel simple.</span>
            <div>
              <span>DESIGN</span><i />
              <span>DEVELOPMENT</span><i />
              <span>GROWTH</span>
            </div>
          </div>
        </section>

        <section aria-labelledby="services-title" className="services-section section-pad" id="services">
          <div className="content-width">
            <div className="section-heading">
              <div>
                <p className="eyebrow section-eyebrow">HOW WE CAN HELP</p>
                <h2 id="services-title">The right tools for<br /><span>your next move.</span></h2>
              </div>
              <p className="section-intro">
                One partner for your digital presence—from the first design
                decision to the details that keep everything running.
              </p>
            </div>

            <div className="services-grid">
              {services.map((service) => (
                <a
                  className="service-card"
                  href={`${baseUrl}services/${service.slug}/`}
                  key={service.slug}
                >
                  <div className="service-card-top">
                    <span className="service-icon"><Icon name={service.icon} /></span>
                    <span className="service-number">{service.number}</span>
                  </div>
                  <h3>{service.name}</h3>
                  <p>{service.description}</p>
                  <div className="service-tags">
                    {service.tags.map((tag) => <span key={tag}>{tag}</span>)}
                  </div>
                  <span className="service-card-link">
                    Explore service <ArrowIcon diagonal />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="approach-title" className="approach-section section-pad" id="approach">
          <div className="content-width approach-inner">
            <div className="approach-intro">
              <p className="eyebrow eyebrow-light"><span className="eyebrow-mark" />A CLEAR WAY FORWARD</p>
              <h2 id="approach-title">Good work starts<br />with <span>good questions.</span></h2>
              <p>
                Every project is different. Our process keeps the work
                collaborative, focused and connected to the result you need.
              </p>
              <a className="approach-link" href="#contact">
                Tell us what you&apos;re working on <ArrowIcon />
              </a>
            </div>
            <div className="process-list">
              {processSteps.map((step) => (
                <article className="process-step" key={step.number}>
                  <span className="process-number">{step.number}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </div>
                  <ArrowIcon diagonal />
                </article>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="technology-title" className="technology-section section-pad" id="technology">
          <div className="content-width technology-inner">
            <div>
              <p className="eyebrow section-eyebrow">TOOLS THAT FIT THE JOB</p>
              <h2 id="technology-title">Modern technology.<br /><span>Practical thinking.</span></h2>
            </div>
            <div className="technology-copy">
              <p>
                We choose tools to match your goals, team and customers. The
                result is a solution that feels right to use—and makes sense
                to maintain.
              </p>
              <div aria-label="Technologies and platforms" className="technology-list">
                {technologies.map((technology) => (
                  <span key={technology}>{technology}</span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="contact-title" className="contact-section" id="contact">
          <div className="contact-shape contact-shape-one" />
          <div className="contact-shape contact-shape-two" />
          <div className="content-width contact-inner">
            <div className="contact-copy">
              <p className="eyebrow eyebrow-light"><span className="eyebrow-mark" />LET&apos;S BUILD WHAT&apos;S NEXT</p>
              <h2 id="contact-title">Have an idea?<br /><span>Let&apos;s make it happen.</span></h2>
              <p>
                Share what you&apos;re looking to create. We&apos;ll start with a
                conversation and find a clear next step together.
              </p>
              <a
                className="button button-light"
                href={`mailto:${email}?subject=Project%20enquiry%20-%20Shree%20Balaji%20Technologies`}
              >
                Email us about your project <ArrowIcon diagonal />
              </a>
            </div>

            <div className="contact-card">
              <span className="contact-card-label">START A CONVERSATION</span>
              <a className="contact-method" href={`mailto:${email}`}>
                <span className="contact-method-icon">@</span>
                <span><small>EMAIL</small><b>{email}</b></span>
                <ArrowIcon diagonal />
              </a>
              <a className="contact-method" href={`tel:${phone}`}>
                <span className="contact-method-icon">↗</span>
                <span><small>CALL</small><b>+91 79720 74138</b></span>
                <ArrowIcon diagonal />
              </a>
              <a
                className="contact-method"
                href={whatsappUrl}
                rel="noreferrer"
                target="_blank"
              >
                <span className="contact-method-icon whatsapp-icon">w</span>
                <span><small>WHATSAPP</small><b>Message us</b></span>
                <ArrowIcon diagonal />
              </a>
              <div className="contact-location">
                <Icon name="pin" />
                <span>Based in Badlapur</span>
              </div>
            </div>
          </div>
        </section>
          </>
        )}
      </main>

      <footer className="site-footer">
        <div className="content-width footer-inner">
          <a className="footer-brand" href={`${baseUrl}#top`}>
            <img src={logoUrl} alt="Shree Balaji Technologies" />
          </a>
          <p>Innovate <span>·</span> Design <span>·</span> Transform</p>
          <a className="back-to-top" href={`${baseUrl}#top`}>Back to top <ArrowIcon diagonal /></a>
          <small>© {new Date().getFullYear()} Shree Balaji Technologies</small>
        </div>
      </footer>
    </div>
  )
}

export default App
