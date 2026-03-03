# New improvements for the project

## update review model

- add score field - now is a enum Score { NO, NOT_SURE, YES, STRONG_YES }
this information is extracted from the evaluation output

example:

```
## Evaluation Score

**`no`** — Not worth inviting
```

create a service to extract the score from the evaluation output

```
## Evaluation Score

**`not sure`** 
```


- add markdownS3URL field
Store the evaluation output in a markdown file in S3
- repo zip file in S3 - store the url in the database
- create a service to download the repo zip file from S3 and the evaluation output from the markdown file in S3

create a service to store the evaluation output in a markdown file in S3 and in the database
create the S3 config file in the config folder

- add department field

- rename model to review

## create new model for prompt templates

- add the BE prompt_template

- create a service to store the prompt templates in the database and in S3
- add a service to get the prompt template by department
- add a service to update the prompt template by department
- add a service to delete the prompt template by department
- add a service to get all prompt templates
- add a service to create a new prompt template
- add a service add more departments

- create a service to once the evaluation is completed also send a notification to slack and email

- create a document to describe the project and the improvements and also all the endpoints and the usage of the project


## how to select the prompt template to use for the evaluation

- for now we just have BE and undefined
- when BE the template pick the BE prompt template
- when undefined don't pick any template - when retry make the possibility to pick a template manually when department is undefined and update the department in the database


## Questions

- it would be better to instead of using ai sdk with anthropic sdk instead of using directly the '@anthropic-ai/sdk'
give me the pro and cons of using the ai sdk with anthropic sdk and using directly the anthropic api key from the env file