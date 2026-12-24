// Deployed as index.js of Lambda lego_users_data (nodejs14.x), called by REST API logorest: POST /users.
// The API's mapping template passes each field from the query string, so a new field must be added there too.
"use strict";

console.log("Loading function");

var AWS = require("aws-sdk");
var dclient = new AWS.DynamoDB.DocumentClient();

// Existing table for individual user actions.
const USER_ACTIONS_TABLE = "lego_users";

// New table for the result sent when the user selects NO.
const USER_RESULTS_TABLE = "lego_user_results";

exports.handler = function (event, context, callback) {
    console.log("Received event:", JSON.stringify(event));

    // Support the existing direct API Gateway event format and,
    // if needed, an API Gateway event containing a JSON body.
    let request;

    try {
        request =
            typeof event.body === "string"
                ? JSON.parse(event.body)
                : event.body || event;
    } catch (error) {
        console.error("Invalid JSON request:", error);
        callback(error);
        return;
    }

    // NO-button requests contain requestType: "userResult".
    // Save these requests in the new results table.
    if (request.requestType === "userResult") {
        saveUserResult(request, callback);
        return;
    }

    // All other requests remain regular user-action reports.
    saveUserAction(request, callback);
};

// Save a regular building action in the existing lego_users table.
function saveUserAction(request, callback) {
    const params = {
        Item: {
            ActionDetails: request.ActionDetails,
            actionId: request.actionId,
            ActionType: request.ActionType,
            block: request.block,
            group: request.group,
            part: request.part,
            model: request.model,
            step: request.step,
            time: request.time,
            user: request.user
        },
        TableName: USER_ACTIONS_TABLE
    };
    addExperimentId(params.Item, request);

    console.log(
        "Writing regular action:",
        JSON.stringify(params.Item)
    );

    dclient.put(params, function (error, data) {
        if (error) {
            console.error("Could not save regular action:", error);
        } else {
            console.log("Regular action saved");
        }

        callback(error, data);
    });
}

// Save the final result sent by the NO button.
function saveUserResult(request, callback) {
    // Prevent DynamoDB key errors and invalid result records.
    if (
        request.user === undefined ||
        String(request.user).trim() === "" ||
        request.group === undefined ||
        request.completedModelCount === undefined ||
        request.time === undefined
    ) {
        const error = new Error(
            "userResult requires user, group, completedModelCount and time"
        );

        console.error(error.message);
        callback(error);
        return;
    }

    const params = {
        Item: {
            // Partition key in lego_user_results.
            user: String(request.user),

            group: request.group,
            completedModelCount: Number(request.completedModelCount),

            // Sort key in lego_user_results.
            time: Number(request.time),

            resultType: "NO"
        },
        TableName: USER_RESULTS_TABLE
    };
    addExperimentId(params.Item, request);

    console.log(
        "Writing NO result:",
        JSON.stringify(params.Item)
    );

    dclient.put(params, function (error, data) {
        if (error) {
            console.error("Could not save NO result:", error);
        } else {
            console.log("NO result saved");
        }

        callback(error, data);
    });
}

// Older clients send no experimentId (the mapping template then passes ""):
// leave the attribute out of their records.
function addExperimentId(item, request) {
    if (request.experimentId !== undefined && request.experimentId !== null &&
        String(request.experimentId) !== "") {
        item.experimentId = String(request.experimentId);
    }
}

