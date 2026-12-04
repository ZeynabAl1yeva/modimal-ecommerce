const Price = ({ item }) => {
    if (!item) return null;
    const hasDiscount = item.discountEnabled && item.discountedPrice !== null;
  
    const formatPrice = (val) =>
      new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: item.currency || 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(val);
  
    return (
      <span className="price-wrap">
        <strong>{formatPrice(item.finalPrice ?? item.price)}</strong>
        {hasDiscount && (
          <>
            <del className="old-price">{formatPrice(item.price)}</del>
            <span className="discount-badge">-{item.discountPercentage}%</span>
          </>
        )}
      </span>
    );
  };
  
  export default Price;