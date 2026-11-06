import React from 'react';

const RecipeSummary = ({ recipe }) => {
    if (!recipe) return null;

    const { title, ingredients = [], steps = [], prepTime, cookTime } = recipe;

    return (
        <div className="card border-0 bg-light shadow-sm my-3 rounded-4 overflow-hidden">
            <div className="card-header bg-primary text-white p-3 border-0">
                <h5 className="mb-0 fw-bold">{title || 'Recipe Details'}</h5>
                {(prepTime || cookTime) && (
                    <div className="small opacity-75 mt-1">
                        {prepTime && <span className="me-3">Prep: {prepTime}</span>}
                        {cookTime && <span>Cook: {cookTime}</span>}
                    </div>
                )}
                </div>

                <div className="card-body p-3">
                    {ingredients.length > 0 && (
                        <div className="mb-3">
                            <h6 className="fw-semibold text-secondary mb-2">Ingredients</h6>
                            <ul className="list-group list-group-flush rounded-3">
                                {ingredients.map((item, idx) => (
                                    <li key={idx} className="list-group-item bg-transparent px-2 py-1 small border-bottom-0">{item}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                  {steps.length > 0 0 && (
                    <div>
                        <h6 className="fw-semibold text-secondary mb-2">Instructions</h6>
                        <ol className="mb-0 ps-3">
                            {steps.map((step, idx) => (
                                <li key={idx} className="small mb-1">
                                    {steps}
                                </li>
                            ))}
                        </ol>
                    </div>
                  )}
                </div>
            </div>
    );
};

export default RecipeSummary;