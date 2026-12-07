import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import './Breadcrumb.css';

const Breadcrumb = ({ items = [] }) => {
  if (!items.length) return null;

  return (
    <nav className="app-breadcrumb" aria-label="Breadcrumb">
      <Link to="/">Home</Link>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <Fragment key={`${item.label}-${idx}`}>
            <span>/</span>
            {isLast || !item.to ? (
              <span className="crumb-current">{item.label}</span>
            ) : (
              <Link to={item.to}>{item.label}</Link>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
};

export default Breadcrumb;