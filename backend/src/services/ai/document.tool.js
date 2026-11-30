import * as z from 'zod';
import { tool } from 'langchain';
import { searchUserDocuments } from '../rag/document.service.js';

/**
 * @tool searchDocuments
 * @description Retrieval step of RAG: finds passages in the current user's uploaded PDFs.
 */
export const searchDocuments = tool(
    async ({ query }, config) => {
        const { userId } = config.configurable;
        const { hasDocuments, results } = await searchUserDocuments({ userId, query });
        if (!hasDocuments) return 'The user has not uploaded any documents.';
        if (results.length === 0) return 'No relevant passages were found in the user\'s documents.';
        return JSON.stringify(results);
    },
    {
        name: 'searchDocuments',
        description: `
        Search the PDFs the current user has uploaded and return the most relevant passages,
        each with its source file name and page number.
        Use this tool:
        - When the user asks about "my document", "the PDF", "the file", or content they uploaded.
        - When a question may be answered by the user's own documents.
        Write a specific search query, not the whole conversation.
        `,
        schema: z.object({
            query: z.string().min(1).describe('What to look for in the documents')
        })
    }
);
