import { services } from './services'
import { ArrowIcon } from './icons'

function ServicePage({ service }) {
  const baseUrl = import.meta.env.BASE_URL
  const relatedServices = service.related
    .map((slug) => services.find((item) => item.slug === slug))
    .filter(Boolean)

  return (
    <article className="service-page">
      <section aria-labelledby="service-page-title" className="service-page-hero">
        <div className="content-width">
          <nav aria-label="Breadcrumb" className="service-breadcrumb">
            <a href={`${baseUrl}#top`}>Home</a>
            <span>/</span>
            <a href={`${baseUrl}#services`}>Services</a>
            <span>/</span>
            <span aria-current="page">{service.name}</span>
          </nav>

          <div className="service-page-hero-grid">
            <div className="service-page-copy">
              <p className="eyebrow section-eyebrow">
                SERVICE {service.number} <span>·</span> SHREE BALAJI TECHNOLOGIES
              </p>
              <h1 id="service-page-title">{service.detailTitle}</h1>
              <p className="service-page-intro">{service.detailIntro}</p>
              <div className="service-page-actions">
                <a className="button button-primary" href={`${baseUrl}#contact`}>
                  Discuss this service <ArrowIcon diagonal />
                </a>
                <a className="text-link" href={`${baseUrl}#services`}>
                  All services <ArrowIcon />
                </a>
              </div>
            </div>

            <aside aria-label={`${service.name} summary`} className="service-summary-card">
              <div className="service-summary-top">
                <span className="service-summary-icon">
                  <span>{service.number}</span>
                </span>
                <span className="service-number">{service.number} / 07</span>
              </div>
              <p className="summary-label">WHAT WE CAN HELP WITH</p>
              <h2>{service.name}</h2>
              <p>{service.description}</p>
              <div className="service-tags">
                {service.tags.map((tag) => <span key={tag}>{tag}</span>)}
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="service-includes-title"
        className="service-includes section-pad"
      >
        <div className="content-width">
          <div className="service-section-heading">
            <div>
              <p className="eyebrow section-eyebrow">A THOUGHTFUL SCOPE</p>
              <h2 id="service-includes-title">What this service can include.</h2>
            </div>
            <p>
              We shape the work around what you need now, with room to build on
              it as your business changes.
            </p>
          </div>

          <div className="service-deliverables">
            {service.deliverables.map((item, index) => (
              <article className="deliverable-card" key={item.title}>
                <span className="deliverable-index">
                  0{index + 1}
                </span>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="service-scope-note">
            <span className="scope-note-mark" />
            <p>
              {service.scopeNote ??
                'The final scope depends on your goals, current setup, content and required integrations. We will review these together before work begins.'}
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="service-process-title" className="service-page-process">
        <div className="content-width service-process-inner">
          <div>
            <p className="eyebrow eyebrow-light">
              <span className="eyebrow-mark" />
              A CLEAR WAY FORWARD
            </p>
            <h2 id="service-process-title">From first conversation<br />to a confident launch.</h2>
            <p>
              You stay part of the process. We agree on priorities, share
              progress and review the important details before delivery.
            </p>
          </div>
          <ol className="service-process-list">
            <li><span>01</span><div><b>Understand</b><small>Goals, audience and current setup</small></div></li>
            <li><span>02</span><div><b>Plan</b><small>Scope, platform and project milestones</small></div></li>
            <li><span>03</span><div><b>Deliver</b><small>Build, review and prepare for launch</small></div></li>
          </ol>
        </div>
      </section>

      <section aria-labelledby="related-services-title" className="related-services section-pad">
        <div className="content-width">
          <div className="service-section-heading">
            <div>
              <p className="eyebrow section-eyebrow">KEEP EXPLORING</p>
              <h2 id="related-services-title">More ways we can help.</h2>
            </div>
            <a className="text-link" href={`${baseUrl}#services`}>
              View all services <ArrowIcon />
            </a>
          </div>
          <div className="related-services-grid">
            {relatedServices.map((item) => (
              <a
                className="related-service-card"
                href={`${baseUrl}services/${item.slug}/`}
                key={item.slug}
              >
                <span className="service-number">{item.number}</span>
                <h3>{item.name}</h3>
                <span className="related-card-link">
                  Explore service <ArrowIcon diagonal />
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="service-contact-title" className="service-page-cta">
        <div className="content-width service-cta-inner">
          <div>
            <p className="eyebrow eyebrow-light">
              <span className="eyebrow-mark" />
              READY WHEN YOU ARE
            </p>
            <h2 id="service-contact-title">Let&apos;s talk about<br />your {service.name.toLowerCase()} project.</h2>
          </div>
          <div className="service-cta-actions">
            <a
              className="button button-light"
              href="mailto:kolhedhiraj76@gmail.com?subject=Project%20enquiry%20-%20Shree%20Balaji%20Technologies"
            >
              Email us <ArrowIcon diagonal />
            </a>
            <a
              className="service-whatsapp-link"
              href="https://wa.me/917972074138?text=Hi%2C%20I%27d%20like%20to%20discuss%20a%20project."
              rel="noreferrer"
              target="_blank"
            >
              Message on WhatsApp <ArrowIcon diagonal />
            </a>
          </div>
        </div>
      </section>
    </article>
  )
}

export default ServicePage
