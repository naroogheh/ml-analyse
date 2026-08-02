from __future__ import annotations

from sklearn.base import BaseEstimator

from ml_service.algorithms import (
    adaboost,
    decision_tree,
    elastic_net,
    extra_trees,
    gaussian_nb,
    gradient_boosting,
    knn,
    linear_regression,
    logistic_regression,
    random_forest,
    ridge,
    svm,
)


def classification_models(train_size: int) -> list[tuple[str, BaseEstimator, str]]:
    return [
        logistic_regression.classifier(),
        random_forest.classifier(),
        extra_trees.classifier(),
        gradient_boosting.classifier(),
        adaboost.classifier(),
        decision_tree.classifier(),
        knn.classifier(train_size),
        svm.classifier(),
        gaussian_nb.classifier(),
    ]


def regression_models(train_size: int) -> list[tuple[str, BaseEstimator, str]]:
    return [
        linear_regression.regressor(),
        ridge.regressor(),
        elastic_net.regressor(),
        random_forest.regressor(),
        extra_trees.regressor(),
        gradient_boosting.regressor(),
        adaboost.regressor(),
        decision_tree.regressor(),
        knn.regressor(train_size),
    ]
