export const getStockStatus = (quantity, lowThreshold = 5) => {
    if (quantity <= 0)
        return "out";
    if (quantity <= lowThreshold)
        return "low";
    return "ok";
};
